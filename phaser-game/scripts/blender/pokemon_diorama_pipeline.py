#!/usr/bin/env python3
"""
Pokemon Korea — Blender (bpy) & glTF 2.0 Diorama Asset Pipeline
================================================================
Dual-mode 3D modeling & remaster script:
  1. Inside Blender 4.x / 5.x:
       /Applications/Blender.app/Contents/MacOS/Blender --background \
         --python scripts/blender/pokemon_diorama_pipeline.py
     Builds beveled/subdivided diorama props with Principled BSDF materials,
     remasters untextured architectural GLBs, saves `blender/pokemon_diorama.blend`,
     and exports `.glb` assets into `public/assets/map3d/`.
  2. Standalone Python 3 (with numpy):
       python3 scripts/blender/pokemon_diorama_pipeline.py
     Synthesizes the exact same smooth beveled 3D meshes, vertex normals, and
     PBR glTF 2.0 `.glb` binaries directly, and repairs/vertex-paints
     `public/assets/map3d/jongmyo.glb` and `public/assets/map3d/soolstation.glb`.
"""

from __future__ import annotations

import json
import math
import struct
from pathlib import Path
from typing import List, Tuple

import numpy as np

PROJECT_ROOT = Path(__file__).resolve().parents[2]
MAP3D_DIR = PROJECT_ROOT / "public" / "assets" / "map3d"
DIORAMA_DIR = MAP3D_DIR / "diorama"
BLEND_OUT = PROJECT_ROOT / "blender" / "pokemon_diorama.blend"


def srgb_to_linear(rgb: Tuple[float, float, float]) -> Tuple[float, float, float]:
    out = []
    for c in rgb:
        c = max(0.0, min(1.0, c))
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (out[0], out[1], out[2])


def hex_to_linear(hex_val: int) -> np.ndarray:
    r = ((hex_val >> 16) & 0xFF) / 255.0
    g = ((hex_val >> 8) & 0xFF) / 255.0
    b = (hex_val & 0xFF) / 255.0
    lr, lg, lb = srgb_to_linear((r, g, b))
    return np.array([lr, lg, lb], dtype=np.float32)


def quat_rotate(q: Tuple[float, float, float, float], pts: np.ndarray) -> np.ndarray:
    x, y, z, w = q
    qvec = np.array([x, y, z], dtype=np.float32)
    uv = np.cross(qvec, pts)
    uuv = np.cross(qvec, uv)
    return pts + 2.0 * (w * uv + uuv)


# ── Smooth Beveled / Stylized Mesh Primitives (Toy-Diorama Aesthetic) ────────

class MeshBuilder:
    def __init__(self) -> None:
        self.positions: List[np.ndarray] = []
        self.normals: List[np.ndarray] = []
        self.colors: List[np.ndarray] = []
        self.indices: List[np.ndarray] = []
        self.vert_count = 0

    def add_mesh(
        self,
        pos: np.ndarray,
        nrm: np.ndarray,
        idx: np.ndarray,
        hex_color: int,
        ao_bottom: float = 0.86,
    ) -> None:
        pos = np.asarray(pos, dtype=np.float32)
        nrm = np.asarray(nrm, dtype=np.float32)
        norms = np.linalg.norm(nrm, axis=1, keepdims=True)
        nrm = np.where(norms > 1e-6, nrm / np.maximum(norms, 1e-6), np.array([[0.0, 1.0, 0.0]], dtype=np.float32))
        idx = np.asarray(idx, dtype=np.uint32) + self.vert_count

        base_rgb = hex_to_linear(hex_color)
        y_min = float(pos[:, 1].min()) if len(pos) else 0.0
        y_span = max(1e-4, float(pos[:, 1].max() - y_min))
        ny = np.clip((pos[:, 1] - y_min) / y_span, 0.0, 1.0)
        shade = ao_bottom + (1.04 - ao_bottom) * ny + 0.04 * np.maximum(0.0, nrm[:, 1])
        col = np.empty((len(pos), 4), dtype=np.float32)
        col[:, 0] = np.clip(base_rgb[0] * shade, 0.0, 1.0)
        col[:, 1] = np.clip(base_rgb[1] * shade, 0.0, 1.0)
        col[:, 2] = np.clip(base_rgb[2] * shade, 0.0, 1.0)
        col[:, 3] = 1.0

        self.positions.append(pos)
        self.normals.append(nrm)
        self.colors.append(col)
        self.indices.append(idx)
        self.vert_count += len(pos)

    def add_rounded_box(
        self,
        cx: float,
        cy: float,
        cz: float,
        sx: float,
        sy: float,
        sz: float,
        hex_color: int,
        roundness: float = 0.24,
        segs_u: int = 18,
        segs_v: int = 12,
        rot_x: float = 0.0,
        rot_y: float = 0.0,
        rot_z: float = 0.0,
    ) -> None:
        """Superellipsoid rounded block (beveled toy-diorama silhouette, no sharp cube edges)."""
        e = max(0.12, min(0.85, roundness))
        pos = []
        nrm = []
        for iv in range(segs_v + 1):
            v = -math.pi / 2 + math.pi * (iv / segs_v)
            cv, sv = math.cos(v), math.sin(v)
            for iu in range(segs_u + 1):
                u = -math.pi + 2.0 * math.pi * (iu / segs_u)
                cu, su = math.cos(u), math.sin(u)

                def spow(val: float, p: float) -> float:
                    return math.copysign(abs(val) ** p, val)

                px = 0.5 * sx * spow(cv, e) * spow(cu, e)
                py = 0.5 * sy * spow(sv, e)
                pz = 0.5 * sz * spow(cv, e) * spow(su, e)

                nx = spow(cv, 2.0 - e) * spow(cu, 2.0 - e) / max(1e-4, sx)
                ny = spow(sv, 2.0 - e) / max(1e-4, sy)
                nz = spow(cv, 2.0 - e) * spow(su, 2.0 - e) / max(1e-4, sz)
                pos.append([px, py, pz])
                nrm.append([nx, ny, nz])

        P = np.array(pos, dtype=np.float32)
        N = np.array(nrm, dtype=np.float32)
        for ang, axis in ((rot_x, "x"), (rot_y, "y"), (rot_z, "z")):
            if abs(ang) > 1e-6:
                ca, sa = math.cos(ang), math.sin(ang)
                if axis == "x":
                    R = np.array([[1, 0, 0], [0, ca, -sa], [0, sa, ca]], dtype=np.float32)
                elif axis == "y":
                    R = np.array([[ca, 0, sa], [0, 1, 0], [-sa, 0, ca]], dtype=np.float32)
                else:
                    R = np.array([[ca, -sa, 0], [sa, ca, 0], [0, 0, 1]], dtype=np.float32)
                P = P @ R.T
                N = N @ R.T
        P += np.array([cx, cy, cz], dtype=np.float32)

        tris = []
        stride = segs_u + 1
        for iv in range(segs_v):
            for iu in range(segs_u):
                a = iv * stride + iu
                b = a + 1
                c = a + stride
                d = c + 1
                tris.extend([a, b, d, a, d, c])
        self.add_mesh(P, N, np.array(tris, dtype=np.uint32), hex_color)

    def add_sphere(
        self,
        cx: float,
        cy: float,
        cz: float,
        rx: float,
        ry: float,
        rz: float,
        hex_color: int,
        segs_u: int = 18,
        segs_v: int = 12,
        hemi_top: bool = False,
        hemi_bottom: bool = False,
    ) -> None:
        v0 = 0.0 if hemi_top else -math.pi / 2
        v1 = 0.0 if hemi_bottom else math.pi / 2
        pos, nrm = [], []
        for iv in range(segs_v + 1):
            v = v0 + (v1 - v0) * (iv / segs_v)
            cv, sv = math.cos(v), math.sin(v)
            for iu in range(segs_u + 1):
                u = 2.0 * math.pi * (iu / segs_u)
                cu, su = math.cos(u), math.sin(u)
                pos.append([cx + rx * cv * cu, cy + ry * sv, cz + rz * cv * su])
                nrm.append([cv * cu / max(1e-4, rx), sv / max(1e-4, ry), cv * su / max(1e-4, rz)])
        tris = []
        stride = segs_u + 1
        for iv in range(segs_v):
            for iu in range(segs_u):
                a = iv * stride + iu
                b = a + 1
                c = a + stride
                d = c + 1
                tris.extend([a, d, b, a, c, d])
        self.add_mesh(np.array(pos), np.array(nrm), np.array(tris, dtype=np.uint32), hex_color)

    def add_cylinder(
        self,
        cx: float,
        cy: float,
        cz: float,
        r_top: float,
        r_bot: float,
        h: float,
        hex_color: int,
        segs: int = 16,
        rot_x: float = 0.0,
        rot_y: float = 0.0,
        rot_z: float = 0.0,
    ) -> None:
        pos, nrm, tris = [], [], []
        slope = (r_bot - r_top) / max(1e-4, h)
        for iy, (yy, rr) in enumerate(((-0.5 * h, r_bot), (0.5 * h, r_top))):
            for i in range(segs + 1):
                a = 2.0 * math.pi * (i / segs)
                ca, sa = math.cos(a), math.sin(a)
                pos.append([rr * ca, yy, rr * sa])
                nrm.append([ca, slope, sa])
        stride = segs + 1
        for i in range(segs):
            a, b = i, i + 1
            c, d = stride + i, stride + i + 1
            tris.extend([a, c, b, b, c, d])
        # Caps
        for is_top, yy, rr in ((False, -0.5 * h, r_bot), (True, 0.5 * h, r_top)):
            if rr < 1e-4:
                continue
            center_idx = len(pos)
            ny = 1.0 if is_top else -1.0
            pos.append([0.0, yy, 0.0])
            nrm.append([0.0, ny, 0.0])
            ring_start = len(pos)
            for i in range(segs + 1):
                a = 2.0 * math.pi * (i / segs)
                pos.append([rr * math.cos(a), yy, rr * math.sin(a)])
                nrm.append([0.0, ny, 0.0])
            for i in range(segs):
                if is_top:
                    tris.extend([center_idx, ring_start + i + 1, ring_start + i])
                else:
                    tris.extend([center_idx, ring_start + i, ring_start + i + 1])

        P = np.array(pos, dtype=np.float32)
        N = np.array(nrm, dtype=np.float32)
        for ang, axis in ((rot_x, "x"), (rot_y, "y"), (rot_z, "z")):
            if abs(ang) > 1e-6:
                ca, sa = math.cos(ang), math.sin(ang)
                if axis == "x":
                    R = np.array([[1, 0, 0], [0, ca, -sa], [0, sa, ca]], dtype=np.float32)
                elif axis == "y":
                    R = np.array([[ca, 0, sa], [0, 1, 0], [-sa, 0, ca]], dtype=np.float32)
                else:
                    R = np.array([[ca, -sa, 0], [sa, ca, 0], [0, 0, 1]], dtype=np.float32)
                P = P @ R.T
                N = N @ R.T
        P += np.array([cx, cy, cz], dtype=np.float32)
        self.add_mesh(P, N, np.array(tris, dtype=np.uint32), hex_color)

    def export_glb(self, out_path: Path, name: str, roughness: float = 0.50, metallic: float = 0.04) -> None:
        P = np.vstack(self.positions).astype(np.float32)
        N = np.vstack(self.normals).astype(np.float32)
        C = np.vstack(self.colors).astype(np.float32)
        I = np.concatenate(self.indices).astype(np.uint32)

        # Normalize feet to y = 0
        P[:, 1] -= float(P[:, 1].min())

        b_pos = P.tobytes()
        b_nrm = N.tobytes()
        b_col = C.tobytes()
        b_idx = I.tobytes()

        blob = bytearray()
        views = []

        def push_view(raw: bytes, target: int) -> int:
            while len(blob) % 4 != 0:
                blob.append(0)
            off = len(blob)
            blob.extend(raw)
            views.append({"buffer": 0, "byteOffset": off, "byteLength": len(raw), "target": target})
            return len(views) - 1

        v_pos = push_view(b_pos, 34962)
        v_nrm = push_view(b_nrm, 34962)
        v_col = push_view(b_col, 34962)
        v_idx = push_view(b_idx, 34963)
        while len(blob) % 4 != 0:
            blob.append(0)

        p_min = [float(x) for x in P.min(axis=0)]
        p_max = [float(x) for x in P.max(axis=0)]

        gltf = {
            "asset": {"version": "2.0", "generator": "PokemonKorea Blender Diorama Pipeline"},
            "scene": 0,
            "scenes": [{"name": name, "nodes": [0]}],
            "nodes": [{"name": name, "mesh": 0}],
            "materials": [
                {
                    "name": f"{name}_DioramaSatin",
                    "pbrMetallicRoughness": {
                        "baseColorFactor": [1.0, 1.0, 1.0, 1.0],
                        "metallicFactor": metallic,
                        "roughnessFactor": roughness,
                    },
                    "doubleSided": False,
                }
            ],
            "meshes": [
                {
                    "name": name,
                    "primitives": [
                        {
                            "attributes": {"POSITION": 0, "NORMAL": 1, "COLOR_0": 2},
                            "indices": 3,
                            "material": 0,
                        }
                    ],
                }
            ],
            "accessors": [
                {
                    "bufferView": v_pos,
                    "componentType": 5126,
                    "count": int(len(P)),
                    "type": "VEC3",
                    "min": p_min,
                    "max": p_max,
                },
                {
                    "bufferView": v_nrm,
                    "componentType": 5126,
                    "count": int(len(N)),
                    "type": "VEC3",
                },
                {
                    "bufferView": v_col,
                    "componentType": 5126,
                    "count": int(len(C)),
                    "type": "VEC4",
                },
                {
                    "bufferView": v_idx,
                    "componentType": 5125,
                    "count": int(len(I)),
                    "type": "SCALAR",
                },
            ],
            "bufferViews": views,
            "buffers": [{"byteLength": len(blob)}],
        }

        json_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
        while len(json_bytes) % 4 != 0:
            json_bytes += b" "

        total_len = 12 + 8 + len(json_bytes) + 8 + len(blob)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        with out_path.open("wb") as f:
            f.write(struct.pack("<III", 0x46546C67, 2, total_len))
            f.write(struct.pack("<II", len(json_bytes), 0x4E4F534A))
            f.write(json_bytes)
            f.write(struct.pack("<II", len(blob), 0x004E4942))
            f.write(blob)


# ── 1. Cozy Pokémon Town Mailbox (`poke_mailbox.glb`) ────────────────────────

def build_poke_mailbox() -> MeshBuilder:
    m = MeshBuilder()
    # Rounded cobblestone plinth + warm honey-oak post
    m.add_cylinder(0.0, 0.045, 0.0, 0.16, 0.19, 0.09, 0xCFC7BA, segs=18)
    m.add_rounded_box(0.0, 0.34, 0.0, 0.11, 0.54, 0.11, 0xA86B3E, roundness=0.35)
    m.add_rounded_box(0.0, 0.58, 0.0, 0.22, 0.06, 0.28, 0x8A542E, roundness=0.30)
    # Chubby red Pokémon-town postbox barrel + arched tin hood
    m.add_rounded_box(0.0, 0.72, 0.0, 0.28, 0.24, 0.36, 0xE6483D, roundness=0.36)
    m.add_cylinder(0.0, 0.83, 0.0, 0.145, 0.145, 0.37, 0xE6483D, segs=20, rot_x=math.pi / 2)
    # Cream front door face & mail slot
    m.add_rounded_box(0.0, 0.74, 0.175, 0.22, 0.22, 0.04, 0xFFF5E4, roundness=0.32)
    m.add_rounded_box(0.0, 0.81, 0.192, 0.15, 0.032, 0.03, 0x3C3538, roundness=0.25)
    # Mini Poké Ball emblem on front
    m.add_sphere(0.0, 0.70, 0.195, 0.055, 0.055, 0.024, 0xE6483D, hemi_top=True)
    m.add_sphere(0.0, 0.70, 0.195, 0.055, 0.055, 0.024, 0xFFFFFF, hemi_bottom=True)
    m.add_rounded_box(0.0, 0.70, 0.205, 0.112, 0.014, 0.018, 0x2B2930, roundness=0.2)
    m.add_sphere(0.0, 0.70, 0.214, 0.020, 0.020, 0.014, 0xFFFDF6)
    # Cute golden mail flag on right side
    m.add_cylinder(0.155, 0.79, 0.04, 0.012, 0.012, 0.18, 0xF5C249, segs=10)
    m.add_rounded_box(0.155, 0.86, 0.085, 0.022, 0.065, 0.10, 0xFFCB47, roundness=0.3)
    return m


# ── 2. Cozy Pokémon Flower & Berry Cart (`poke_flower_cart.glb`) ─────────────

def build_poke_flower_cart() -> MeshBuilder:
    m = MeshBuilder()
    # Two spoked wooden wheels + front legs
    for sx in (-0.30, 0.30):
        m.add_cylinder(sx, 0.17, -0.06, 0.16, 0.16, 0.055, 0x7E4E2E, segs=18, rot_z=math.pi / 2)
        m.add_cylinder(sx * 1.03, 0.17, -0.06, 0.055, 0.055, 0.07, 0xE8BC5A, segs=12, rot_z=math.pi / 2)
    for sx in (-0.21, 0.21):
        m.add_cylinder(sx, 0.13, 0.22, 0.028, 0.032, 0.26, 0x7E4E2E, segs=10)
    # Mint & honey-oak cart planter box + push handles
    m.add_rounded_box(0.0, 0.33, 0.04, 0.56, 0.22, 0.66, 0x5AB89E, roundness=0.26)
    m.add_rounded_box(0.0, 0.43, 0.04, 0.60, 0.055, 0.70, 0xD99B5E, roundness=0.28)
    m.add_rounded_box(0.0, 0.44, 0.04, 0.50, 0.04, 0.60, 0x5C3E2B, roundness=0.2)
    for sx in (-0.22, 0.22):
        m.add_cylinder(sx, 0.38, -0.38, 0.022, 0.022, 0.26, 0xA86B3E, segs=10, rot_x=1.25)
    # Lush foliage puffs + pastel flowers (sakura pink, buttercup yellow, sky blue, cream)
    foliage = [
        (-0.14, 0.52, -0.10, 0.17, 0x5AB552),
        (0.14, 0.53, -0.08, 0.16, 0x4CA04B),
        (-0.12, 0.51, 0.16, 0.16, 0x67C259),
        (0.13, 0.52, 0.15, 0.17, 0x52AD4E),
        (0.0, 0.56, 0.03, 0.19, 0x6BC85E),
    ]
    for fx, fy, fz, fr, fc in foliage:
        m.add_sphere(fx, fy, fz, fr, fr * 0.78, fr, fc)
    blossoms = [
        (-0.16, 0.64, -0.10, 0xFF8AB5),
        (0.16, 0.65, -0.07, 0xFFD44E),
        (-0.11, 0.63, 0.18, 0x86D8FF),
        (0.14, 0.64, 0.16, 0xFFF7DA),
        (0.0, 0.69, 0.03, 0xFF7FA8),
        (0.03, 0.63, -0.17, 0xFFD44E),
    ]
    for bx, by, bz, bc in blossoms:
        for k in range(5):
            ang = k * (2.0 * math.pi / 5.0)
            m.add_sphere(bx + 0.042 * math.cos(ang), by, bz + 0.042 * math.sin(ang), 0.036, 0.022, 0.036, bc)
        m.add_sphere(bx, by + 0.015, bz, 0.024, 0.018, 0.024, 0xFFA828)
    # Four slender canopy posts + striped pastel parasol awning
    for sx in (-0.25, 0.25):
        for sz in (-0.24, 0.28):
            m.add_cylinder(sx, 0.70, sz, 0.018, 0.020, 0.58, 0x8A5834, segs=8)
    for idx_s in range(5):
        ox = -0.24 + idx_s * 0.12
        col = 0xFF7E79 if idx_s % 2 == 0 else 0xFFF8EB
        m.add_rounded_box(ox, 1.01, 0.02, 0.135, 0.055, 0.74, col, roundness=0.28, rot_x=0.10)
    return m


# ── 3. Korean Elemental Shrine Gate (`sacred_shrine_gate.glb`) ───────────────

def build_sacred_shrine_gate() -> MeshBuilder:
    m = MeshBuilder()
    # Stepped granite Woldae dais
    m.add_rounded_box(0.0, 0.06, 0.0, 1.72, 0.12, 0.88, 0xCFC8BA, roundness=0.22)
    m.add_rounded_box(0.0, 0.15, 0.0, 1.48, 0.09, 0.72, 0xE3DDD0, roundness=0.22)
    # Twin rounded stone drum bases & vermilion Dancheong pillars
    for sx in (-0.54, 0.54):
        m.add_cylinder(sx, 0.25, 0.0, 0.13, 0.16, 0.14, 0xBFB7A8, segs=16)
        m.add_cylinder(sx, 0.96, 0.0, 0.085, 0.10, 1.34, 0xD24335, segs=16)
        m.add_cylinder(sx, 1.54, 0.0, 0.105, 0.095, 0.10, 0x458E76, segs=16)
    # Double crimson Hongsalmun crossbeams + golden vertical spindles + Taegeuk medallion
    m.add_rounded_box(0.0, 1.36, 0.0, 1.48, 0.095, 0.15, 0xD24335, roundness=0.26)
    m.add_rounded_box(0.0, 1.58, 0.0, 1.66, 0.11, 0.18, 0xD24335, roundness=0.26)
    for i in range(-3, 4):
        m.add_cylinder(i * 0.15, 1.47, 0.0, 0.018, 0.018, 0.22, 0xF0C04E, segs=8)
    m.add_sphere(0.0, 1.47, 0.0, 0.085, 0.085, 0.04, 0xF5C84C)
    # Celadon-jade upturned Korean Giwa roof + ridge + golden Chimi finials
    m.add_rounded_box(0.0, 1.72, 0.0, 1.88, 0.16, 0.64, 0x38665C, roundness=0.30)
    m.add_rounded_box(0.0, 1.84, 0.0, 1.38, 0.13, 0.44, 0x447A6E, roundness=0.32)
    for sx in (-1, 1):
        m.add_rounded_box(sx * 0.92, 1.78, 0.0, 0.28, 0.10, 0.62, 0x38665C, roundness=0.32, rot_z=-sx * 0.34)
        m.add_rounded_box(sx * 0.66, 1.94, 0.0, 0.10, 0.14, 0.12, 0xF0C04E, roundness=0.28)
    # Floating luminous spirit crystal & golden halo ring in the shrine opening
    m.add_sphere(0.0, 0.86, 0.0, 0.14, 0.20, 0.14, 0xA6EDFF, segs_u=14, segs_v=10)
    m.add_cylinder(0.0, 0.86, 0.0, 0.23, 0.23, 0.035, 0xF2C654, segs=20, rot_x=math.pi / 2)
    return m


# ── 4. Remaster Existing Blender Architectural GLBs (`jongmyo` & `soolstation`)

def remaster_architectural_glb(glb_path: Path, kind: str) -> Tuple[int, int]:
    """
    Injects PBR satin material (`metallicFactor=0.04`, `roughnessFactor=0.54`)
    and post-rotation world-space `COLOR_0` vertex colors directly into an
    untextured Blender `.glb` binary on disk.
    """
    raw = glb_path.read_bytes()
    magic, version, _ = struct.unpack_from("<III", raw, 0)
    assert magic == 0x46546C67 and version == 2, f"Invalid GLB: {glb_path}"
    j_len, j_type = struct.unpack_from("<II", raw, 12)
    assert j_type == 0x4E4F534A
    gltf = json.loads(raw[20 : 20 + j_len])

    b_off = 20 + j_len
    b_len, b_type = struct.unpack_from("<II", raw, b_off)
    assert b_type == 0x004E4942
    bin_chunk = bytearray(raw[b_off + 8 : b_off + 8 + b_len])

    # Strip any prior injected COLOR_0 bufferView if re-running idempotently
    orig_len = gltf.get("extras", {}).get("pkOrigBinLength")
    if orig_len is not None:
        bin_chunk = bin_chunk[:orig_len]
        gltf["bufferViews"] = gltf["bufferViews"][: gltf["extras"]["pkOrigViews"]]
        gltf["accessors"] = gltf["accessors"][: gltf["extras"]["pkOrigAccessors"]]
    else:
        gltf["extras"] = {
            "pkOrigBinLength": len(bin_chunk),
            "pkOrigViews": len(gltf.get("bufferViews", [])),
            "pkOrigAccessors": len(gltf.get("accessors", [])),
        }

    # Find mesh -> node rotation
    mesh_quats = {}
    for node in gltf.get("nodes", []):
        if "mesh" in node:
            q = tuple(node.get("rotation", [0.0, 0.0, 0.0, 1.0]))
            mesh_quats[node["mesh"]] = q

    def read_vec3(acc_idx: int) -> np.ndarray:
        acc = gltf["accessors"][acc_idx]
        bv = gltf["bufferViews"][acc["bufferView"]]
        offset = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
        count = acc["count"]
        stride = bv.get("byteStride", 12)
        if stride == 12:
            return np.frombuffer(bin_chunk, dtype=np.float32, count=count * 3, offset=offset).reshape(count, 3).copy()
        arr = np.empty((count, 3), dtype=np.float32)
        for i in range(count):
            arr[i] = struct.unpack_from("<fff", bin_chunk, offset + i * stride)
        return arr

    # Pass 1: compute global post-rotation world bounds
    world_min = np.array([1e9, 1e9, 1e9], dtype=np.float32)
    world_max = np.array([-1e9, -1e9, -1e9], dtype=np.float32)
    for m_idx, mesh in enumerate(gltf.get("meshes", [])):
        q = mesh_quats.get(m_idx, (0.0, 0.0, 0.0, 1.0))
        for prim in mesh.get("primitives", []):
            pos_w = quat_rotate(q, read_vec3(prim["attributes"]["POSITION"]))
            world_min = np.minimum(world_min, pos_w.min(axis=0))
            world_max = np.maximum(world_max, pos_w.max(axis=0))

    size = np.maximum(world_max - world_min, 1e-4)
    center = 0.5 * (world_min + world_max)

    gltf["materials"] = [
        {
            "name": f"PokemonKorea_{kind}_Satin",
            "pbrMetallicRoughness": {
                "baseColorFactor": [1.0, 1.0, 1.0, 1.0],
                "metallicFactor": 0.04,
                "roughnessFactor": 0.54,
            },
            "doubleSided": False,
        }
    ]

    total_verts = 0
    for m_idx, mesh in enumerate(gltf.get("meshes", [])):
        q = mesh_quats.get(m_idx, (0.0, 0.0, 0.0, 1.0))
        for prim in mesh.get("primitives", []):
            pos_w = quat_rotate(q, read_vec3(prim["attributes"]["POSITION"]))
            if "NORMAL" in prim["attributes"]:
                nrm_w = quat_rotate(q, read_vec3(prim["attributes"]["NORMAL"]))
                n_len = np.linalg.norm(nrm_w, axis=1, keepdims=True)
                nrm_w = np.where(n_len > 1e-6, nrm_w / np.maximum(n_len, 1e-6), np.array([[0.0, 1.0, 0.0]], dtype=np.float32))
            else:
                nrm_w = np.tile(np.array([[0.0, 1.0, 0.0]], dtype=np.float32), (len(pos_w), 1))

            ny = np.clip((pos_w[:, 1] - world_min[1]) / size[1], 0.0, 1.0)
            nx = (pos_w[:, 0] - center[0]) / (size[0] * 0.5)
            nz = (pos_w[:, 2] - center[2]) / (size[2] * 0.5)
            up = nrm_w[:, 1]

            rgb = np.zeros((len(pos_w), 3), dtype=np.float32)

            if kind == "jongmyo":
                granite_top = hex_to_linear(0xE8E2D6)
                granite_side = hex_to_linear(0xD2CABD)
                vermilion = hex_to_linear(0xCE4335)
                hanji = hex_to_linear(0xF6E8CE)
                jade = hex_to_linear(0x459279)
                gold = hex_to_linear(0xE2B04E)
                giwa_dark = hex_to_linear(0x32484C)
                giwa_mid = hex_to_linear(0x49666A)

                m_base = ny < 0.21
                m_roof = (~m_base) & ((ny >= 0.58) | ((ny > 0.48) & (up > 0.42)))
                m_frieze = (~m_base) & (~m_roof) & (ny >= 0.50)
                m_wall = (~m_base) & (~m_roof) & (~m_frieze)

                rgb[m_base] = np.where((up[m_base] > 0.62)[:, None], granite_top, granite_side)
                rib = (0.5 + 0.5 * np.sin(nx[m_roof] * 46.0))[:, None]
                rgb[m_roof] = giwa_dark * (1.0 - rib * 0.48) + giwa_mid * (rib * 0.48)
                band = (np.abs(np.sin(nx[m_frieze] * 24.0)) > 0.55)[:, None]
                rgb[m_frieze] = np.where(band, jade, gold)
                pillar = ((np.abs(np.sin(nx[m_wall] * 20.0)) > 0.56) | (np.abs(nx[m_wall]) > 0.88))[:, None]
                rgb[m_wall] = np.where(pillar, vermilion, hanji)
            else:
                plinth_top = hex_to_linear(0xE4DED2)
                plinth_side = hex_to_linear(0xCCC4B6)
                brick = hex_to_linear(0xCC5B49)
                limestone = hex_to_linear(0xF4EAD6)
                window_glow = hex_to_linear(0xFFE69E)
                slate_roof = hex_to_linear(0x485B72)
                copper_a = hex_to_linear(0x57A895)
                copper_b = hex_to_linear(0x7CC8B4)
                finial_gold = hex_to_linear(0xEEC052)

                radial = np.hypot(nx * 0.92, nz * 0.95)
                m_base = ny < 0.13
                m_finial = (~m_base) & (ny > 0.89) & (radial < 0.24)
                m_dome = (~m_base) & (~m_finial) & (((ny > 0.56) & (radial < 0.38)) | ((ny > 0.68) & (radial < 0.48)))
                m_roof = (~m_base) & (~m_finial) & (~m_dome) & (ny > 0.57) & (up > 0.38)
                m_facade = (~m_base) & (~m_finial) & (~m_dome) & (~m_roof)

                rgb[m_base] = np.where((up[m_base] > 0.60)[:, None], plinth_top, plinth_side)
                rgb[m_finial] = finial_gold
                d_rib = (0.5 + 0.5 * np.sin(np.arctan2(nz[m_dome], nx[m_dome]) * 16.0))[:, None]
                rgb[m_dome] = copper_a * (1.0 - d_rib * 0.45) + copper_b * (d_rib * 0.45)
                rgb[m_roof] = slate_roof

                ny_f = ny[m_facade]
                nx_f = nx[m_facade]
                nz_n = np.abs(nrm_w[m_facade, 2])
                stone_band = (np.abs(ny_f - 0.28) < 0.032) | (np.abs(ny_f - 0.49) < 0.034) | (np.abs(np.sin(nx_f * 15.0)) > 0.82)
                win_bay = (~stone_band) & (ny_f > 0.20) & (ny_f < 0.46) & (np.abs(np.sin(nx_f * 15.0)) < 0.34) & (nz_n > 0.55)
                fac_col = np.where(stone_band[:, None], limestone, brick)
                fac_col = np.where(win_bay[:, None], window_glow, fac_col)
                rgb[m_facade] = fac_col

            ao = (0.90 + 0.14 * ny + 0.04 * np.maximum(0.0, up))[:, None]
            rgba = np.empty((len(pos_w), 4), dtype=np.float32)
            rgba[:, :3] = np.clip(rgb * ao, 0.0, 1.0)
            rgba[:, 3] = 1.0

            while len(bin_chunk) % 4 != 0:
                bin_chunk.append(0)
            col_off = len(bin_chunk)
            col_bytes = rgba.tobytes()
            bin_chunk.extend(col_bytes)

            bv_idx = len(gltf["bufferViews"])
            gltf["bufferViews"].append(
                {
                    "buffer": 0,
                    "byteOffset": col_off,
                    "byteLength": len(col_bytes),
                    "target": 34962,
                }
            )
            acc_idx = len(gltf["accessors"])
            gltf["accessors"].append(
                {
                    "bufferView": bv_idx,
                    "componentType": 5126,
                    "count": int(len(pos_w)),
                    "type": "VEC4",
                }
            )
            prim["attributes"]["COLOR_0"] = acc_idx
            prim["material"] = 0
            total_verts += len(pos_w)

    while len(bin_chunk) % 4 != 0:
        bin_chunk.append(0)
    gltf["buffers"][0]["byteLength"] = len(bin_chunk)

    new_json = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    while len(new_json) % 4 != 0:
        new_json += b" "
    total_len = 12 + 8 + len(new_json) + 8 + len(bin_chunk)
    with glb_path.open("wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, total_len))
        f.write(struct.pack("<II", len(new_json), 0x4E4F534A))
        f.write(new_json)
        f.write(struct.pack("<II", len(bin_chunk), 0x004E4942))
        f.write(bin_chunk)
    return total_verts, total_len


def maybe_save_blender_project() -> None:
    """When invoked inside Blender (`bpy`), assemble all diorama GLBs into a clean `.blend` scene."""
    try:
        import bpy  # type: ignore
    except ImportError:
        return

    bpy.ops.wm.read_factory_settings(use_empty=True)
    assets = [
        ("poke_mailbox", DIORAMA_DIR / "poke_mailbox.glb", (-2.4, 0.0, 0.0)),
        ("poke_flower_cart", DIORAMA_DIR / "poke_flower_cart.glb", (0.0, 0.0, 0.0)),
        ("sacred_shrine_gate", DIORAMA_DIR / "sacred_shrine_gate.glb", (2.8, 0.0, 0.0)),
    ]
    for label, path, loc in assets:
        if path.exists():
            bpy.ops.import_scene.gltf(filepath=str(path))
            for obj in bpy.context.selected_objects:
                obj.location = (obj.location.x + loc[0], obj.location.y + loc[1], obj.location.z + loc[2])
                if obj.type == "MESH":
                    bev = obj.modifiers.new(name="PokemonSoftBevel", type="BEVEL")
                    bev.width = 0.008
                    bev.segments = 2

    BLEND_OUT.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND_OUT))
    print(f"[bpy] Saved interactive Blender project -> {BLEND_OUT}")


def main() -> None:
    DIORAMA_DIR.mkdir(parents=True, exist_ok=True)

    mailbox_path = DIORAMA_DIR / "poke_mailbox.glb"
    build_poke_mailbox().export_glb(mailbox_path, "PokeMailbox", roughness=0.46, metallic=0.05)
    print(f"[glb] Built {mailbox_path.relative_to(PROJECT_ROOT)} ({mailbox_path.stat().st_size:,} B)")

    cart_path = DIORAMA_DIR / "poke_flower_cart.glb"
    build_poke_flower_cart().export_glb(cart_path, "PokeFlowerCart", roughness=0.52, metallic=0.03)
    print(f"[glb] Built {cart_path.relative_to(PROJECT_ROOT)} ({cart_path.stat().st_size:,} B)")

    shrine_path = DIORAMA_DIR / "sacred_shrine_gate.glb"
    build_sacred_shrine_gate().export_glb(shrine_path, "SacredShrineGate", roughness=0.48, metallic=0.05)
    print(f"[glb] Built {shrine_path.relative_to(PROJECT_ROOT)} ({shrine_path.stat().st_size:,} B)")

    for fname, kind in (("jongmyo.glb", "jongmyo"), ("soolstation.glb", "soolstation")):
        target = MAP3D_DIR / fname
        if target.exists():
            verts, size_b = remaster_architectural_glb(target, kind)
            print(f"[glb] Remastered {target.relative_to(PROJECT_ROOT)} ({verts:,} verts, {size_b:,} B)")

    maybe_save_blender_project()


if __name__ == "__main__":
    main()
