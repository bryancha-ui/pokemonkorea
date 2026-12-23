#!/usr/bin/env python3
"""
Pokemon Korea — Blender (bpy) & glTF 2.0 Legends: Arceus Visual Upgrade Pipeline
=================================================================================
Dual-mode 3D asset & sumi-watercolor texture pipeline inspired by
Pokémon Legends: Arceus (포켓몬 레전드 아르세우스 — 히스이 수묵·수채화 셀 셰이딩):

  1. Inside Blender 4.x / 5.x:
       /Applications/Blender.app/Contents/MacOS/Blender --background \
         --python scripts/blender/legends_arceus_pipeline.py
     Generates all 3D meshes & sumi-watercolor textures, imports the `.glb` props
     into organized Blender collections with Bevel/WeightedNormal modifiers,
     builds the `Hisui_SumiWatercolor_Shader` node tree & Freestyle sumi-ink
     outline scene setup, and saves `blender/legends_arceus_onnuri.blend`.

  2. Standalone Python 3 (with numpy):
       python3 scripts/blender/legends_arceus_pipeline.py
     Synthesizes smooth beveled 3D meshes with baked Hisui sumi-ink ambient
     occlusion + warm parchment/cool indigo vertex shading directly to glTF 2.0
     `.glb` binaries in `public/assets/map3d/arceus/`, and paints seamless
     `arceus_ukiyoe_horizon.png` and `arceus_washi_grain.png` into
     `public/assets/textures3d/`.
"""

from __future__ import annotations

import json
import math
import struct
import zlib
from pathlib import Path
from typing import List, Tuple

import numpy as np

PROJECT_ROOT = Path(__file__).resolve().parents[2]
ARCEUS_GLB_DIR = PROJECT_ROOT / "public" / "assets" / "map3d" / "arceus"
TEXTURES3D_DIR = PROJECT_ROOT / "public" / "assets" / "textures3d"
BLEND_OUT = PROJECT_ROOT / "blender" / "legends_arceus_onnuri.blend"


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


def write_rgba_png(out_path: Path, rgba: np.ndarray) -> None:
    """Write an (H, W, 4) uint8 numpy array as a standard RGBA PNG."""
    arr = np.asarray(rgba, dtype=np.uint8)
    h, w, ch = arr.shape
    assert ch == 4
    # Prepend PNG filter byte 0 (None) to each scanline
    raw_rows = np.hstack([np.zeros((h, 1), dtype=np.uint8), arr.reshape(h, w * 4)]).tobytes()
    compressed = zlib.compress(raw_rows, level=9)

    def chunk(tag: bytes, payload: bytes) -> bytes:
        crc = zlib.crc32(tag + payload) & 0xFFFFFFFF
        return struct.pack(">I", len(payload)) + tag + payload + struct.pack(">I", crc)

    ihdr = struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with out_path.open("wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n")
        f.write(chunk(b"IHDR", ihdr))
        f.write(chunk(b"IDAT", compressed))
        f.write(chunk(b"IEND", b""))


# ── Hisui Sumi-Watercolor Stylized Mesh Builder ───────────────────────────────

class ArceusMeshBuilder:
    """Builds smooth beveled 3D meshes with Hisui sumi-ink AO & parchment-sun tint."""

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
        ao_bottom: float = 0.78,
        emissive_boost: float = 1.0,
    ) -> None:
        pos = np.asarray(pos, dtype=np.float32)
        nrm = np.asarray(nrm, dtype=np.float32)
        norms = np.linalg.norm(nrm, axis=1, keepdims=True)
        nrm = np.where(
            norms > 1e-6,
            nrm / np.maximum(norms, 1e-6),
            np.array([[0.0, 1.0, 0.0]], dtype=np.float32),
        )
        idx = np.asarray(idx, dtype=np.uint32) + self.vert_count

        base_rgb = hex_to_linear(hex_color)
        indigo_ink = hex_to_linear(0x252D44)
        parchment_sun = hex_to_linear(0xFFF3D6)

        y_min = float(pos[:, 1].min()) if len(pos) else 0.0
        y_span = max(1e-4, float(pos[:, 1].max() - y_min))
        ny = np.clip((pos[:, 1] - y_min) / y_span, 0.0, 1.0)
        sun_dir = np.array([-0.42, 0.76, 0.49], dtype=np.float32)
        ndotl = np.clip(nrm @ sun_dir, 0.0, 1.0)

        # Subtle procedural watercolor wash mottled variation in object space
        wash = 0.96 + 0.06 * np.sin(pos[:, 0] * 11.3 + pos[:, 2] * 9.7) * np.cos(pos[:, 1] * 13.1)
        shade = (ao_bottom + (1.05 - ao_bottom) * ny + 0.08 * ndotl) * wash

        shaded_rgb = base_rgb[None, :] * shade[:, None]
        # Cool sumi-indigo grounding in lower crevices + warm parchment sun kiss on upward faces
        crevice = (1.0 - ny)[:, None] * 0.14
        sun_kiss = (ndotl * ny)[:, None] * 0.09
        final_rgb = shaded_rgb * (1.0 - crevice) + indigo_ink[None, :] * crevice * 0.35 + parchment_sun[None, :] * sun_kiss
        final_rgb = np.clip(final_rgb * emissive_boost, 0.0, 1.0)

        col = np.empty((len(pos), 4), dtype=np.float32)
        col[:, :3] = final_rgb
        col[:, 3] = 1.0

        self.positions.append(pos)
        self.normals.append(nrm)
        self.colors.append(col)
        self.indices.append(idx)
        self.vert_count += len(pos)

    @staticmethod
    def _rotate(P: np.ndarray, N: np.ndarray, rx: float, ry: float, rz: float) -> Tuple[np.ndarray, np.ndarray]:
        for ang, axis in ((rx, "x"), (ry, "y"), (rz, "z")):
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
        return P, N

    def add_rounded_box(
        self,
        cx: float,
        cy: float,
        cz: float,
        sx: float,
        sy: float,
        sz: float,
        hex_color: int,
        roundness: float = 0.25,
        segs_u: int = 16,
        segs_v: int = 10,
        rot_x: float = 0.0,
        rot_y: float = 0.0,
        rot_z: float = 0.0,
        emissive_boost: float = 1.0,
    ) -> None:
        e = max(0.12, min(0.88, roundness))
        pos, nrm = [], []

        def spow(val: float, p: float) -> float:
            return math.copysign(abs(val) ** p, val)

        for iv in range(segs_v + 1):
            v = -math.pi / 2 + math.pi * (iv / segs_v)
            cv, sv = math.cos(v), math.sin(v)
            for iu in range(segs_u + 1):
                u = -math.pi + 2.0 * math.pi * (iu / segs_u)
                cu, su = math.cos(u), math.sin(u)
                pos.append([
                    0.5 * sx * spow(cv, e) * spow(cu, e),
                    0.5 * sy * spow(sv, e),
                    0.5 * sz * spow(cv, e) * spow(su, e),
                ])
                nrm.append([
                    spow(cv, 2.0 - e) * spow(cu, 2.0 - e) / max(1e-4, sx),
                    spow(sv, 2.0 - e) / max(1e-4, sy),
                    spow(cv, 2.0 - e) * spow(su, 2.0 - e) / max(1e-4, sz),
                ])
        P, N = self._rotate(np.array(pos, dtype=np.float32), np.array(nrm, dtype=np.float32), rot_x, rot_y, rot_z)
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
        self.add_mesh(P, N, np.array(tris, dtype=np.uint32), hex_color, emissive_boost=emissive_boost)

    def add_sphere(
        self,
        cx: float,
        cy: float,
        cz: float,
        rx: float,
        ry: float,
        rz: float,
        hex_color: int,
        segs_u: int = 16,
        segs_v: int = 10,
        hemi_top: bool = False,
        hemi_bottom: bool = False,
        rot_x: float = 0.0,
        rot_y: float = 0.0,
        rot_z: float = 0.0,
        emissive_boost: float = 1.0,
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
                pos.append([rx * cv * cu, ry * sv, rz * cv * su])
                nrm.append([cv * cu / max(1e-4, rx), sv / max(1e-4, ry), cv * su / max(1e-4, rz)])
        P, N = self._rotate(np.array(pos, dtype=np.float32), np.array(nrm, dtype=np.float32), rot_x, rot_y, rot_z)
        P += np.array([cx, cy, cz], dtype=np.float32)
        tris = []
        stride = segs_u + 1
        for iv in range(segs_v):
            for iu in range(segs_u):
                a = iv * stride + iu
                b = a + 1
                c = a + stride
                d = c + 1
                tris.extend([a, d, b, a, c, d])
        self.add_mesh(P, N, np.array(tris, dtype=np.uint32), hex_color, emissive_boost=emissive_boost)

    def add_cylinder(
        self,
        cx: float,
        cy: float,
        cz: float,
        r_top: float,
        r_bot: float,
        h: float,
        hex_color: int,
        segs: int = 14,
        rot_x: float = 0.0,
        rot_y: float = 0.0,
        rot_z: float = 0.0,
        emissive_boost: float = 1.0,
    ) -> None:
        pos, nrm, tris = [], [], []
        slope = (r_bot - r_top) / max(1e-4, h)
        for yy, rr in ((-0.5 * h, r_bot), (0.5 * h, r_top)):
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

        P, N = self._rotate(np.array(pos, dtype=np.float32), np.array(nrm, dtype=np.float32), rot_x, rot_y, rot_z)
        P += np.array([cx, cy, cz], dtype=np.float32)
        self.add_mesh(P, N, np.array(tris, dtype=np.uint32), hex_color, emissive_boost=emissive_boost)

    def add_waving_banner(
        self,
        cx: float,
        cy: float,
        cz: float,
        width_z: float,
        height_y: float,
        thickness_x: float,
        hex_color: int,
        segs_z: int = 10,
        segs_y: int = 14,
        wave_amp: float = 0.045,
        rot_y: float = 0.0,
    ) -> None:
        """Sculpted wind-rippled Hisui cloth banner (both front & back faces + thickness)."""
        pos, nrm, tris = [], [], []
        for side in (-0.5, 0.5):
            base_idx = len(pos)
            for iy in range(segs_y + 1):
                fy = iy / segs_y
                y = (fy - 0.5) * height_y
                for iz in range(segs_z + 1):
                    fz = iz / segs_z
                    z = fz * width_z
                    flutter = wave_amp * fz * math.sin(fz * 4.2 - fy * 3.1)
                    dx_dz = wave_amp * (math.sin(fz * 4.2 - fy * 3.1) + fz * 4.2 * math.cos(fz * 4.2 - fy * 3.1))
                    x = side * thickness_x + flutter
                    nx = 1.0 if side > 0 else -1.0
                    nz = -dx_dz * nx
                    pos.append([x, y, z])
                    nrm.append([nx, 0.04, nz])
            stride = segs_z + 1
            for iy in range(segs_y):
                for iz in range(segs_z):
                    a = base_idx + iy * stride + iz
                    b = a + 1
                    c = a + stride
                    d = c + 1
                    if side > 0:
                        tris.extend([a, b, d, a, d, c])
                    else:
                        tris.extend([a, d, b, a, c, d])
        P, N = self._rotate(np.array(pos, dtype=np.float32), np.array(nrm, dtype=np.float32), 0.0, rot_y, 0.0)
        P += np.array([cx, cy, cz], dtype=np.float32)
        self.add_mesh(P, N, np.array(tris, dtype=np.uint32), hex_color)

    def add_ancient_wooden_pokeball(self, cx: float, cy: float, cz: float, r: float, rot_y: float = 0.0) -> None:
        """Iconic Legends: Arceus handcrafted Apricorn-red & darkened-tumblestone/wood Poké Ball with brass steam latch."""
        # Upper carved crimson-lacquered Apricorn cap + lower seasoned walnut base
        self.add_sphere(cx, cy, cz, r, r, r, 0xC83E2B, hemi_top=True, rot_y=rot_y)
        self.add_sphere(cx, cy, cz, r, r, r, 0xE6D8BE, hemi_bottom=True, rot_y=rot_y)
        # Equatorial forged iron/ebony seam ring
        self.add_cylinder(cx, cy, cz, r * 1.025, r * 1.025, r * 0.16, 0x28262E, segs=20)
        # Top brass steam-release chimney cap (signature Hisuian Poké Ball detail!)
        self.add_cylinder(cx, cy + r * 0.96, cz, r * 0.17, r * 0.21, r * 0.16, 0xDDA848, segs=12)
        self.add_cylinder(cx, cy + r * 1.04, cz, r * 0.09, r * 0.09, r * 0.08, 0x2A2628, segs=10)
        # Front forged brass clasp & latch button oriented along rot_y
        fx = cx + math.sin(rot_y) * (r * 0.97)
        fz = cz + math.cos(rot_y) * (r * 0.97)
        self.add_rounded_box(fx, cy, fz, r * 0.42, r * 0.46, r * 0.16, 0xD9A443, roundness=0.32, rot_y=rot_y)
        bx = cx + math.sin(rot_y) * (r * 1.05)
        bz = cz + math.cos(rot_y) * (r * 1.05)
        self.add_sphere(bx, cy, bz, r * 0.14, r * 0.14, r * 0.09, 0xFFF5DC, rot_y=rot_y)

    def export_glb(self, out_path: Path, name: str, roughness: float = 0.62, metallic: float = 0.03) -> None:
        P = np.vstack(self.positions).astype(np.float32)
        N = np.vstack(self.normals).astype(np.float32)
        C = np.vstack(self.colors).astype(np.float32)
        I = np.concatenate(self.indices).astype(np.uint32)

        # Anchor lowest vertex cleanly at y = 0 and center X/Z
        P[:, 1] -= float(P[:, 1].min())
        P[:, 0] -= float(0.5 * (P[:, 0].min() + P[:, 0].max()))
        P[:, 2] -= float(0.5 * (P[:, 2].min() + P[:, 2].max()))

        blob = bytearray()
        views = []

        def push_view(raw: bytes, target: int) -> int:
            while len(blob) % 4 != 0:
                blob.append(0)
            off = len(blob)
            blob.extend(raw)
            views.append({"buffer": 0, "byteOffset": off, "byteLength": len(raw), "target": target})
            return len(views) - 1

        v_pos = push_view(P.tobytes(), 34962)
        v_nrm = push_view(N.tobytes(), 34962)
        v_col = push_view(C.tobytes(), 34962)
        v_idx = push_view(I.tobytes(), 34963)
        while len(blob) % 4 != 0:
            blob.append(0)

        gltf = {
            "asset": {
                "version": "2.0",
                "generator": "PokemonKorea Blender Legends: Arceus Sumi-Watercolor Pipeline",
            },
            "scene": 0,
            "scenes": [{"name": name, "nodes": [0]}],
            "nodes": [{"name": name, "mesh": 0}],
            "materials": [
                {
                    "name": f"{name}_HisuiWatercolor",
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
                    "min": [float(x) for x in P.min(axis=0)],
                    "max": [float(x) for x in P.max(axis=0)],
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


# ── 1. Survey Corps Base Camp (`arceus_base_camp.glb`) ────────────────────────

def build_arceus_base_camp() -> ArceusMeshBuilder:
    m = ArceusMeshBuilder()
    # Compacted earthen & woven straw mat camp apron
    m.add_cylinder(0.0, 0.03, 0.0, 1.38, 1.46, 0.06, 0x9C896A, segs=24)
    m.add_rounded_box(-0.26, 0.07, -0.06, 1.42, 0.05, 1.18, 0xC8B284, roundness=0.20)

    # Pitched Hisui Survey Corps canvas tent (warm unbleached hemp + indigo trim)
    for side in (-1, 1):
        m.add_rounded_box(
            -0.26 + side * 0.36, 0.56, -0.10,
            0.09, 1.08, 1.24,
            0xEFE3C8, roundness=0.26, rot_z=side * 0.54,
        )
        # Indigo Survey Corps lower canvas stripe
        m.add_rounded_box(
            -0.26 + side * 0.52, 0.31, -0.10,
            0.095, 0.44, 1.25,
            0x2B4168, roundness=0.24, rot_z=side * 0.54,
        )
    # Dark interior tent shadow + cedar A-frame ridge poles & golden finial
    m.add_rounded_box(-0.26, 0.42, -0.12, 0.68, 0.68, 1.02, 0x26232E, roundness=0.22)
    m.add_cylinder(-0.26, 1.01, -0.10, 0.045, 0.045, 1.46, 0x7A4E2D, segs=12, rot_x=math.pi / 2)
    for sz in (-0.74, 0.54):
        for side in (-1, 1):
            m.add_cylinder(
                -0.26 + side * 0.34, 0.55, sz,
                0.032, 0.040, 1.16, 0x6E4427, segs=10, rot_z=side * 0.54,
            )
    # Rolled indigo bedroll & supply chest inside tent opening
    m.add_cylinder(-0.24, 0.16, 0.32, 0.12, 0.12, 0.46, 0x35507E, segs=14, rot_z=math.pi / 2)
    m.add_rounded_box(0.56, 0.20, -0.34, 0.46, 0.28, 0.34, 0x7C4F2E, roundness=0.22)
    m.add_rounded_box(0.56, 0.24, -0.34, 0.48, 0.06, 0.36, 0xD6A347, roundness=0.20)

    # Poké Ball Crafting Workbench on the right with Apricorns & wooden Poké Balls
    m.add_rounded_box(0.68, 0.46, 0.26, 0.64, 0.08, 0.44, 0x9E6B3E, roundness=0.22)
    for lx in (0.42, 0.94):
        for lz in (0.10, 0.42):
            m.add_cylinder(lx, 0.22, lz, 0.035, 0.04, 0.44, 0x6B4326, segs=8)
    m.add_ancient_wooden_pokeball(0.55, 0.57, 0.25, 0.078, rot_y=0.25)
    m.add_ancient_wooden_pokeball(0.75, 0.56, 0.29, 0.072, rot_y=-0.35)
    m.add_sphere(0.88, 0.54, 0.19, 0.055, 0.062, 0.055, 0xD94B34)

    # Tall cedar lantern post with warm glowing paper lantern
    m.add_cylinder(0.32, 0.68, 0.66, 0.034, 0.045, 1.32, 0x684024, segs=10)
    m.add_cylinder(0.45, 1.28, 0.66, 0.024, 0.024, 0.34, 0x684024, segs=8, rot_z=math.pi / 2)
    m.add_cylinder(0.58, 1.13, 0.66, 0.10, 0.09, 0.24, 0xFFE39E, segs=14, emissive_boost=1.18)
    m.add_cylinder(0.58, 1.26, 0.66, 0.13, 0.12, 0.05, 0x35323C, segs=14)
    return m


# ── 2. Survey Corps Fast-Travel Nobori Flag (`arceus_fast_travel_flag.glb`) ───

def build_arceus_fast_travel_flag() -> ArceusMeshBuilder:
    m = ArceusMeshBuilder()
    # Stacked river-stone cairn footing + hemp rope binding
    cairn = [
        (0.0, 0.09, 0.0, 0.34, 0.18, 0.32, 0x8A8478),
        (-0.14, 0.20, 0.08, 0.21, 0.14, 0.19, 0x7A746A),
        (0.13, 0.19, -0.07, 0.22, 0.15, 0.20, 0x979083),
        (0.02, 0.29, 0.01, 0.23, 0.14, 0.22, 0x857F74),
    ]
    for cx, cy, cz, sx, sy, sz, col in cairn:
        m.add_sphere(cx, cy, cz, sx * 0.65, sy * 0.65, sz * 0.65, col, segs_u=12, segs_v=8)

    # Tall seasoned cedar flag mast + top crossbar + golden Survey spear finial
    m.add_cylinder(0.0, 1.38, 0.0, 0.042, 0.062, 2.68, 0x6F4629, segs=12)
    m.add_cylinder(0.0, 0.42, 0.0, 0.072, 0.072, 0.14, 0xD6BF8E, segs=12)
    m.add_cylinder(0.0, 2.58, 0.27, 0.026, 0.028, 0.62, 0x6F4629, segs=10, rot_x=math.pi / 2)
    m.add_sphere(0.0, 2.78, 0.0, 0.075, 0.11, 0.075, 0xE6B84C, segs_u=12, segs_v=10)

    # Billowing Hisui indigo & parchment Survey Corps vertical Nobori banner
    m.add_waving_banner(0.0, 1.78, 0.06, 0.52, 1.52, 0.026, 0x263D66, wave_amp=0.055)
    # Warm cream Survey Corps center band & golden Galaxy/Onnuri crest
    m.add_waving_banner(0.0, 1.84, 0.10, 0.42, 0.68, 0.034, 0xF5EAD0, wave_amp=0.055)
    m.add_sphere(0.025, 1.86, 0.31, 0.036, 0.14, 0.14, 0xE0A83E)
    # Hanging wooden trail lantern on opposite side of mast
    m.add_cylinder(0.0, 2.08, -0.14, 0.022, 0.022, 0.28, 0x6F4629, segs=8, rot_x=math.pi / 2)
    m.add_rounded_box(0.0, 1.92, -0.24, 0.14, 0.20, 0.14, 0xFFE39B, roundness=0.28, emissive_boost=1.16)
    return m


# ── 3. Apricorn Tree & Tumblestone Ore Node (`arceus_apricorn_tumblestone.glb`)

def build_arceus_apricorn_tumblestone() -> ArceusMeshBuilder:
    m = ArceusMeshBuilder()
    # Mossy earthen mound + gnarled bonsai-like sumi bark trunk & sweeping branches
    m.add_cylinder(0.0, 0.05, 0.0, 0.72, 0.84, 0.10, 0x697D49, segs=18)
    m.add_cylinder(-0.08, 0.48, -0.04, 0.11, 0.19, 0.90, 0x68432A, segs=12, rot_z=-0.12)
    m.add_cylinder(-0.26, 0.96, 0.05, 0.065, 0.105, 0.56, 0x68432A, segs=10, rot_z=0.58, rot_x=0.18)
    m.add_cylinder(0.16, 1.02, -0.08, 0.06, 0.10, 0.62, 0x68432A, segs=10, rot_z=-0.52, rot_x=-0.14)

    # Layered Hisui watercolor pine-jade & sunlit-sage foliage clouds
    canopy = [
        (-0.34, 1.24, 0.10, 0.38, 0.26, 0.36, 0x458A52),
        (0.24, 1.32, -0.10, 0.40, 0.27, 0.38, 0x569E57),
        (-0.05, 1.50, -0.02, 0.44, 0.30, 0.42, 0x6BB35B),
        (0.02, 1.66, 0.04, 0.30, 0.21, 0.28, 0x89C864),
    ]
    for fx, fy, fz, rx, ry, rz, col in canopy:
        m.add_sphere(fx, fy, fz, rx, ry, rz, col, segs_u=16, segs_v=10)

    # Plump harvestable Red & Amber Apricorns (규토리) hanging under the canopy
    apricorns = [
        (-0.42, 1.04, 0.22, 0xD9412E),
        (0.32, 1.11, 0.14, 0xE58E2E),
        (-0.06, 1.18, 0.30, 0xD9412E),
        (0.14, 1.22, -0.32, 0xE58E2E),
    ]
    for ax, ay, az, acol in apricorns:
        m.add_sphere(ax, ay, az, 0.085, 0.098, 0.085, acol, segs_u=12, segs_v=10)
        m.add_cylinder(ax, ay + 0.09, az, 0.036, 0.048, 0.04, 0x557B3B, segs=8)

    # Faceted glowing Crimson-Amber Tumblestone (옥돌) ore deposit at the base
    m.add_sphere(0.38, 0.18, 0.24, 0.28, 0.20, 0.25, 0x58534E, segs_u=10, segs_v=8)
    crystals = [
        (0.38, 0.38, 0.24, 0.11, 0.44, 0.12, -0.22, 0xE85A34),
        (0.50, 0.30, 0.30, 0.09, 0.34, 0.24, -0.44, 0xF58D3D),
        (0.27, 0.31, 0.33, 0.085, 0.32, 0.30, 0.28, 0xFFAE47),
    ]
    for kx, ky, kz, kr, kh, rx, rz, kcol in crystals:
        m.add_cylinder(kx, ky, kz, 0.012, kr, kh, kcol, segs=6, rot_x=rx, rot_z=rz, emissive_boost=1.14)
    return m


# ── 4. Ancient Wooden Poké Ball Shrine (`arceus_wooden_pokeball_shrine.glb`) ──

def build_arceus_wooden_pokeball_shrine() -> ArceusMeshBuilder:
    m = ArceusMeshBuilder()
    # Moss-kissed stepped Joseon/Hisui granite shrine dais
    m.add_rounded_box(0.0, 0.07, 0.0, 1.06, 0.14, 0.92, 0x8F8A7E, roundness=0.22)
    m.add_rounded_box(0.0, 0.20, 0.0, 0.84, 0.14, 0.72, 0xA8A295, roundness=0.22)
    m.add_cylinder(0.0, 0.44, 0.0, 0.26, 0.31, 0.36, 0xBFB9AC, segs=16)

    # Sacred straw Geumjul / Shimenawa rope & white paper tassels around pillar
    m.add_cylinder(0.0, 0.52, 0.0, 0.285, 0.285, 0.065, 0xDFC488, segs=16)
    for ang in (-0.55, 0.0, 0.55):
        px = math.sin(ang) * 0.295
        pz = math.cos(ang) * 0.295
        m.add_rounded_box(px, 0.45, pz, 0.05, 0.11, 0.02, 0xFAF6EC, roundness=0.18, rot_y=ang)

    # Revered oversized ancient handcrafted Poké Ball enshrined on lotus cushion
    m.add_cylinder(0.0, 0.64, 0.0, 0.24, 0.20, 0.07, 0xD8AE48, segs=16)
    m.add_ancient_wooden_pokeball(0.0, 0.88, 0.0, 0.23, rot_y=0.0)

    # Four timber shrine posts + celadon-jade upturned giwa canopy sheltering the relic
    for sx in (-0.36, 0.36):
        for sz in (-0.30, 0.30):
            m.add_cylinder(sx, 0.82, sz, 0.036, 0.042, 1.12, 0x8F3428, segs=10)
    m.add_rounded_box(0.0, 1.42, 0.0, 1.08, 0.14, 0.92, 0x38645A, roundness=0.30)
    m.add_rounded_box(0.0, 1.53, 0.0, 0.76, 0.12, 0.64, 0x467A6E, roundness=0.32)
    m.add_sphere(0.0, 1.64, 0.0, 0.075, 0.095, 0.075, 0xE8BC4E)
    return m


# ── 5. Noble Warden's Timber Watchtower (`arceus_wardens_watchtower.glb`) ─────

def build_arceus_wardens_watchtower() -> ArceusMeshBuilder:
    m = ArceusMeshBuilder()
    # Four corner stone footings + battered cedar timber legs + cross braces
    for sx in (-1, 1):
        for sz in (-1, 1):
            m.add_cylinder(sx * 0.68, 0.10, sz * 0.68, 0.16, 0.20, 0.20, 0x8B8579, segs=10)
            m.add_cylinder(
                sx * 0.58, 1.18, sz * 0.58,
                0.068, 0.092, 2.22, 0x6D4428, segs=10,
                rot_z=sx * 0.08, rot_x=-sz * 0.08,
            )
    # Cross-bracing beams
    for sz in (-0.58, 0.58):
        m.add_cylinder(0.0, 1.05, sz, 0.036, 0.036, 1.56, 0x7E5131, segs=8, rot_z=0.72)
        m.add_cylinder(0.0, 1.05, sz, 0.036, 0.036, 1.56, 0x7E5131, segs=8, rot_z=-0.72)
    for sx in (-0.58, 0.58):
        m.add_cylinder(sx, 1.05, 0.0, 0.036, 0.036, 1.56, 0x7E5131, segs=8, rot_x=0.72)
        m.add_cylinder(sx, 1.05, 0.0, 0.036, 0.036, 1.56, 0x7E5131, segs=8, rot_x=-0.72)

    # Elevated planked lookout deck + wooden ladder + perimeter balustrade
    m.add_rounded_box(0.0, 2.26, 0.0, 1.46, 0.12, 1.46, 0x9C693D, roundness=0.20)
    for sx in (-0.18, 0.18):
        m.add_cylinder(sx, 1.16, 0.72, 0.028, 0.032, 2.30, 0x7C4E2D, segs=8, rot_x=-0.16)
    for step in range(6):
        yy = 0.34 + step * 0.34
        zz = 0.88 - step * 0.055
        m.add_cylinder(0.0, yy, zz, 0.020, 0.020, 0.38, 0x8F5C36, segs=8, rot_z=math.pi / 2)

    for sx in (-0.64, 0.64):
        for sz in (-0.64, 0.64):
            m.add_cylinder(sx, 2.86, sz, 0.052, 0.058, 1.18, 0x6D4428, segs=10)
    m.add_rounded_box(0.0, 2.66, -0.64, 1.34, 0.07, 0.07, 0x8B5834, roundness=0.2)
    m.add_rounded_box(-0.64, 2.66, 0.0, 0.07, 0.07, 1.34, 0x8B5834, roundness=0.2)
    m.add_rounded_box(0.64, 2.66, 0.0, 0.07, 0.07, 1.34, 0x8B5834, roundness=0.2)

    # Upturned Hisui/Joseon celadon-slate canopy roof + warm signal lantern + twin Survey banners
    m.add_rounded_box(0.0, 3.50, 0.0, 1.84, 0.18, 1.84, 0x355C56, roundness=0.28)
    m.add_rounded_box(0.0, 3.68, 0.0, 1.24, 0.16, 1.24, 0x45736B, roundness=0.30)
    m.add_sphere(0.0, 3.84, 0.0, 0.10, 0.14, 0.10, 0xE6B84C)
    m.add_rounded_box(0.0, 3.12, 0.0, 0.22, 0.28, 0.22, 0xFFE29A, roundness=0.28, emissive_boost=1.20)
    for sx in (-0.72, 0.72):
        m.add_waving_banner(sx, 2.74, 0.64, 0.34, 0.88, 0.025, 0x263D66, wave_amp=0.04, rot_y=sx * 0.25)
    return m


# ── Procedural Sumi-Watercolor & Ukiyo-e Horizon Textures ─────────────────────

def generate_ukiyoe_horizon_png(out_path: Path, width: int = 1024, height: int = 256) -> None:
    """
    Paints a seamless 360° tileable Legends: Arceus ukiyo-e cloud & distant
    sumi-brush mountain scroll (`arceus_ukiyoe_horizon.png`).
    """
    u = np.linspace(0.0, 2.0 * math.pi, width, endpoint=False, dtype=np.float32)[None, :]
    v = np.linspace(0.0, 1.0, height, dtype=np.float32)[:, None]  # 0 = top, 1 = bottom

    # Swirling ukiyo-e stylized cloud contours (periodic in u!)
    swirl = (
        0.48
        + 0.14 * np.sin(u * 3.0 + 0.4)
        + 0.09 * np.cos(u * 5.0 - 1.1)
        + 0.055 * np.sin(u * 9.0 + np.sin(u * 2.0) * 1.6)
        + 0.030 * np.cos(u * 15.0 + v * 6.0)
    )
    swirl_back = (
        0.38
        + 0.12 * np.cos(u * 2.0 - 0.7)
        + 0.08 * np.sin(u * 6.0 + 0.9)
        + 0.04 * np.cos(u * 11.0 - v * 4.5)
    )

    # Distant misty sumi-ink mountain ridge silhouette behind the lower cloud sea
    ridge = (
        0.55
        + 0.11 * np.sin(u * 2.0 + 1.8)
        + 0.07 * np.cos(u * 4.0 - 0.5)
        + 0.045 * np.sin(u * 7.0 + 0.3)
        + 0.02 * np.cos(u * 13.0)
    )

    def smoothstep(e0: np.ndarray | float, e1: np.ndarray | float, x: np.ndarray) -> np.ndarray:
        t = np.clip((x - e0) / np.maximum(1e-5, (e1 - e0)), 0.0, 1.0)
        return t * t * (3.0 - 2.0 * t)

    # Back cloud bank, ink mountain silhouette, and front golden-rimmed cloud scroll
    back_mask = smoothstep(swirl_back - 0.035, swirl_back + 0.045, v) * (1.0 - smoothstep(0.78, 0.97, v))
    mtn_mask = smoothstep(ridge - 0.015, ridge + 0.02, v) * (1.0 - smoothstep(0.80, 0.96, v))
    front_mask = smoothstep(swirl - 0.028, swirl + 0.038, v) * (1.0 - smoothstep(0.82, 0.98, v))

    # Crisp golden-parchment ukiyo-e cloud crest rim + soft sumi-indigo cloud belly
    rim_front = np.exp(-((v - swirl) / 0.026) ** 2)
    rim_back = np.exp(-((v - swirl_back) / 0.030) ** 2)
    ink_contour = np.exp(-((v - (swirl - 0.016)) / 0.010) ** 2)

    # Palette (sRGB 0..1)
    c_parchment = np.array([1.00, 0.96, 0.87], dtype=np.float32)
    c_gold_rim = np.array([1.00, 0.90, 0.68], dtype=np.float32)
    c_cloud_belly = np.array([0.77, 0.83, 0.92], dtype=np.float32)
    c_sumi_mtn = np.array([0.36, 0.46, 0.62], dtype=np.float32)
    c_sumi_line = np.array([0.28, 0.34, 0.48], dtype=np.float32)

    belly_t = np.clip((v - swirl) * 3.4, 0.0, 1.0)[..., None]
    front_col = c_parchment * (1.0 - belly_t) + c_cloud_belly * belly_t
    front_col = front_col + (c_gold_rim - front_col) * np.clip(rim_front[..., None] * 0.65, 0.0, 1.0)
    front_col = front_col * (1.0 - 0.24 * ink_contour[..., None]) + c_sumi_line * (0.24 * ink_contour[..., None])

    back_col = c_parchment * 0.94 * (1.0 - 0.45 * belly_t) + c_cloud_belly * (0.45 * belly_t)
    back_col = back_col + (c_gold_rim - back_col) * np.clip(rim_back[..., None] * 0.40, 0.0, 1.0)

    rgb = np.broadcast_to(c_parchment, (height, width, 3)).copy()
    alpha = np.zeros((height, width), dtype=np.float32)

    # Layer 1: back cloud scroll
    rgb = back_col
    alpha = back_mask * 0.62

    # Layer 2: distant misty sumi-ink mountain ridge
    mtn_a = mtn_mask * 0.46
    rgb = rgb * (1.0 - mtn_a[..., None]) + c_sumi_mtn * mtn_a[..., None]
    alpha = np.maximum(alpha, mtn_a)

    # Layer 3: foreground ukiyo-e cloud bank
    fg_a = front_mask * 0.88
    rgb = rgb * (1.0 - fg_a[..., None]) + front_col * fg_a[..., None]
    alpha = np.maximum(alpha, fg_a)

    # Feather top and bottom cleanly so cylinder edges never show a seam
    edge_fade = smoothstep(0.05, 0.22, v) * (1.0 - smoothstep(0.76, 0.97, v))
    alpha = np.clip(alpha * edge_fade, 0.0, 1.0)

    out = np.empty((height, width, 4), dtype=np.uint8)
    out[..., :3] = np.clip(rgb * 255.0 + 0.5, 0, 255).astype(np.uint8)
    out[..., 3] = np.clip(alpha * 255.0 + 0.5, 0, 255).astype(np.uint8)
    write_rgba_png(out_path, out)


def generate_washi_grain_png(out_path: Path, size: int = 256) -> None:
    """
    Paints a seamless tileable hand-made Korean Hanji / Japanese Washi paper
    fiber & dry-brush watercolor wash texture (`arceus_washi_grain.png`).
    """
    rng = np.random.default_rng(20261222)
    u = np.linspace(0.0, 2.0 * math.pi, size, endpoint=False, dtype=np.float32)
    uu, vv = np.meshgrid(u, u)

    # Periodic multi-octave watercolor wash & brush-fiber streaks
    wash = (
        0.50
        + 0.14 * np.sin(uu * 2.0 + np.cos(vv * 3.0))
        + 0.10 * np.cos(vv * 3.0 - np.sin(uu * 2.0))
        + 0.07 * np.sin(uu * 7.0 + vv * 5.0)
        + 0.05 * np.cos(uu * 13.0 - vv * 11.0)
    )
    # Fine crisscrossing mulberry paper fibers (periodic via FFT filtering)
    noise = rng.normal(0.0, 1.0, (size, size)).astype(np.float32)
    freq = np.fft.fftfreq(size)[:, None]
    freq_x = np.fft.fftfreq(size)[None, :]
    f_rad = np.hypot(freq, freq_x)
    # Band-pass directional fiber filter
    fiber_a = np.real(np.fft.ifft2(np.fft.fft2(noise) * np.exp(-((f_rad - 0.12) / 0.08) ** 2) * (1.0 + 1.4 * np.abs(freq_x) / (f_rad + 1e-4))))
    fiber_b = np.real(np.fft.ifft2(np.fft.fft2(rng.normal(0.0, 1.0, (size, size))) * np.exp(-((f_rad - 0.14) / 0.09) ** 2) * (1.0 + 1.4 * np.abs(freq) / (f_rad + 1e-4))))
    fiber = (fiber_a + fiber_b)
    fiber = (fiber - fiber.mean()) / max(1e-5, float(fiber.std()))

    paper = np.clip(0.54 + (wash - 0.5) * 0.65 + fiber * 0.10, 0.0, 1.0)
    dry_brush = np.clip(0.5 + 0.25 * np.sin(uu * 19.0 + np.sin(vv * 4.0) * 2.0) + fiber * 0.14, 0.0, 1.0)

    out = np.empty((size, size, 4), dtype=np.uint8)
    # R: warm paper fiber luminance, G: watercolor pigment wash, B: dry-brush stroke mask, A: 255
    out[..., 0] = np.clip((0.88 + 0.12 * paper) * 255.0, 0, 255).astype(np.uint8)
    out[..., 1] = np.clip((0.85 + 0.14 * wash) * 255.0, 0, 255).astype(np.uint8)
    out[..., 2] = np.clip((0.82 + 0.18 * dry_brush) * 255.0, 0, 255).astype(np.uint8)
    out[..., 3] = 255
    write_rgba_png(out_path, out)


# ── 6. High-Detail Ancient Hisui Poké Ball (`arceus_hisui_pokeball.glb`) ──────

def build_arceus_hisui_pokeball() -> ArceusMeshBuilder:
    m = ArceusMeshBuilder()
    # Seasoned dark zelkova wood presentation ring cradle
    m.add_cylinder(0.0, 0.035, 0.0, 0.22, 0.26, 0.07, 0x5A3921, segs=20)
    m.add_cylinder(0.0, 0.075, 0.0, 0.19, 0.22, 0.025, 0xCFA246, segs=20)
    # Handcrafted Hisui Poké Ball: vermilion Tumblestone upper dome + warm carved zelkova wood lower bowl
    r = 0.24
    cy = 0.30
    m.add_sphere(0.0, cy, 0.0, r, r, r, 0xC83A28, segs_u=24, segs_v=14, hemi_top=True)
    m.add_sphere(0.0, cy, 0.0, r, r, r, 0x9C6839, segs_u=24, segs_v=14, hemi_bottom=True)
    # Forged dark iron equatorial seam band + brass rivets
    m.add_cylinder(0.0, cy, 0.0, r * 1.028, r * 1.028, r * 0.17, 0x262328, segs=24)
    for i in range(8):
        ang = (2.0 * math.pi * i) / 8.0 + 0.39
        if abs(math.cos(ang)) > 0.85 and math.cos(ang) > 0:
            continue
        rx = math.sin(ang) * (r * 1.035)
        rz = math.cos(ang) * (r * 1.035)
        m.add_sphere(rx, cy, rz, 0.016, 0.016, 0.016, 0xDDA848, segs_u=8, segs_v=6)
    # Signature Hisui top brass steam-vent chimney & dark exhaust bore
    m.add_cylinder(0.0, cy + r * 0.96, 0.0, r * 0.22, r * 0.26, r * 0.12, 0xD9A443, segs=16)
    m.add_cylinder(0.0, cy + r * 1.05, 0.0, r * 0.15, r * 0.18, r * 0.13, 0xE6B84E, segs=16)
    m.add_cylinder(0.0, cy + r * 1.11, 0.0, r * 0.085, r * 0.085, r * 0.05, 0x221E22, segs=12)
    # Front hinged brass clasp plate & latch release stud
    m.add_rounded_box(0.0, cy, r * 0.98, r * 0.44, r * 0.50, r * 0.16, 0xDDA848, roundness=0.30)
    m.add_rounded_box(0.0, cy + r * 0.12, r * 1.04, r * 0.24, r * 0.20, r * 0.10, 0x7A4F2A, roundness=0.28)
    m.add_sphere(0.0, cy - r * 0.05, r * 1.06, r * 0.13, r * 0.13, r * 0.08, 0xFFF4D8, emissive_boost=1.12)
    return m


# ── 7. Celestica Ruin Pillar (`arceus_celestica_ruin_pillar.glb`) ─────────────

def build_arceus_celestica_ruin_pillar() -> ArceusMeshBuilder:
    m = ArceusMeshBuilder()
    # Moss-draped ancient Sinnoh/Onnuri stepped limestone plinth
    m.add_rounded_box(0.0, 0.09, 0.0, 1.18, 0.18, 1.18, 0x8B877B, roundness=0.20)
    m.add_rounded_box(0.0, 0.24, 0.0, 0.92, 0.16, 0.92, 0xA39E90, roundness=0.22)
    m.add_sphere(-0.34, 0.19, 0.32, 0.22, 0.09, 0.18, 0x5E7E48, segs_u=10, segs_v=6)
    m.add_sphere(0.30, 0.32, -0.26, 0.18, 0.07, 0.16, 0x67884E, segs_u=10, segs_v=6)

    # Fluted Celestica temple column shaft + weathered broken upper drums
    m.add_cylinder(0.0, 0.38, 0.0, 0.36, 0.40, 0.14, 0xB8B2A3, segs=16)
    m.add_cylinder(0.0, 1.28, 0.0, 0.28, 0.32, 1.68, 0xCBC5B5, segs=16)
    for i in range(8):
        ang = (2.0 * math.pi * i) / 8.0
        fx = math.sin(ang) * 0.295
        fz = math.cos(ang) * 0.295
        m.add_cylinder(fx, 1.26, fz, 0.036, 0.042, 1.56, 0xB2AC9C, segs=8)
    # Tilted fractured top capital drum
    m.add_cylinder(0.03, 2.18, -0.02, 0.36, 0.30, 0.22, 0xC2BCAC, segs=14, rot_z=0.11, rot_x=-0.07)
    m.add_rounded_box(-0.04, 2.32, 0.02, 0.76, 0.16, 0.72, 0xB5AFA0, roundness=0.22, rot_z=0.10)

    # Sacred golden Arceus Thousand-Arms celestial ring emblem floating/mounted on column crest
    for ang in (-0.75, -0.25, 0.25, 0.75):
        sx = math.sin(ang) * 0.38
        sy = 2.66 + math.cos(ang) * 0.14
        m.add_rounded_box(sx, sy, 0.0, 0.07, 0.26, 0.06, 0xE6B94C, roundness=0.26, rot_z=-ang, emissive_boost=1.12)
    m.add_cylinder(0.0, 2.66, 0.0, 0.30, 0.30, 0.07, 0xE6B94C, segs=20, rot_x=math.pi / 2, emissive_boost=1.12)
    m.add_cylinder(0.0, 2.66, 0.0, 0.19, 0.19, 0.08, 0x8F8A7E, segs=16, rot_x=math.pi / 2)
    m.add_sphere(0.0, 2.66, 0.0, 0.09, 0.09, 0.06, 0x70E6D8, emissive_boost=1.22)
    return m


# ── 8. Jubilife Village Timber Gate (`arceus_jubilife_village_gate.glb`) ──────

def build_arceus_jubilife_village_gate() -> ArceusMeshBuilder:
    m = ArceusMeshBuilder()
    # Twin river-stone footings & sturdy peeled cedar gateway pillars (3.0m clear span)
    for sx in (-1.36, 1.36):
        m.add_cylinder(sx, 0.14, 0.0, 0.26, 0.32, 0.28, 0x898377, segs=12)
        m.add_cylinder(sx, 1.72, 0.0, 0.13, 0.165, 3.02, 0x6E4427, segs=12)
        # Hemp rope lashing collars near top
        m.add_cylinder(sx, 2.74, 0.0, 0.155, 0.155, 0.14, 0xD8C08A, segs=12)
        m.add_cylinder(sx, 2.34, 0.0, 0.150, 0.150, 0.11, 0xD8C08A, segs=12)
        # Diagonal timber buttress struts
        for sz in (-0.36, 0.36):
            m.add_cylinder(sx, 0.56, sz * 0.55, 0.055, 0.068, 0.96, 0x7C4E2D, segs=8, rot_x=sz * 0.82)

    # Lower tie beam + upper overhanging lintel log + celadon-slate Hisui shingle roof cap
    m.add_cylinder(0.0, 2.36, 0.0, 0.095, 0.095, 3.16, 0x7C4E2D, segs=10, rot_z=math.pi / 2)
    m.add_cylinder(0.0, 2.82, 0.0, 0.125, 0.125, 3.74, 0x6A4023, segs=12, rot_z=math.pi / 2)
    m.add_rounded_box(0.0, 3.08, 0.0, 3.96, 0.18, 0.76, 0x355C55, roundness=0.28)
    m.add_rounded_box(0.0, 3.22, 0.0, 3.42, 0.14, 0.52, 0x46746B, roundness=0.30)

    # Central Survey Corps wooden plaque + golden Galaxy/Onnuri emblem
    m.add_rounded_box(0.0, 2.59, 0.0, 0.72, 0.44, 0.14, 0x4A2D1A, roundness=0.22)
    m.add_rounded_box(0.0, 2.59, 0.0, 0.60, 0.34, 0.16, 0xE2B44A, roundness=0.24)
    m.add_sphere(0.0, 2.59, 0.09, 0.11, 0.11, 0.04, 0x263D66)

    # Twin indigo Survey Corps vertical banners & warm paper lanterns flanking the archway
    for sx in (-1.02, 1.02):
        m.add_rounded_box(sx, 2.10, 0.14, 0.20, 0.28, 0.20, 0xFFE39C, roundness=0.30, emissive_boost=1.20)
        m.add_cylinder(sx, 2.26, 0.14, 0.13, 0.12, 0.05, 0x2F2C36, segs=12)
    for sx in (-1.62, 1.62):
        m.add_waving_banner(sx, 1.72, 0.08, 0.38, 1.18, 0.026, 0x253C64, wave_amp=0.045, rot_y=sx * 0.18)
    return m


# ── 9. Jubilife Village Timber House (`arceus_jubilife_house.glb`) ────────────

def build_arceus_jubilife_house() -> ArceusMeshBuilder:
    m = ArceusMeshBuilder()
    # River-stone plinth & front wooden engawa veranda (+Z doorway)
    m.add_rounded_box(0.0, 0.16, 0.0, 3.16, 0.32, 2.52, 0x8A8478, roundness=0.18)
    m.add_rounded_box(0.0, 0.34, 0.14, 3.04, 0.08, 2.56, 0x9C6B3E, roundness=0.18)
    m.add_rounded_box(0.0, 0.14, 1.38, 0.92, 0.24, 0.36, 0x9A9386, roundness=0.20)

    # Warm lime-washi plaster hall + seasoned hinoki timber post-and-beam framing
    m.add_rounded_box(0.0, 1.24, -0.06, 2.74, 1.76, 2.04, 0xF1E5CE, roundness=0.16)
    m.add_rounded_box(0.0, 0.62, -0.06, 2.78, 0.52, 2.08, 0x845531, roundness=0.16)
    for sx in (-1.34, -0.46, 0.46, 1.34):
        for sz in (-1.04, 0.94):
            m.add_rounded_box(sx, 1.24, sz, 0.11, 1.80, 0.11, 0x5E3A21, roundness=0.18)
    for sy in (0.88, 1.98):
        m.add_rounded_box(0.0, sy, 0.94, 2.82, 0.09, 0.10, 0x5E3A21, roundness=0.18)
        m.add_rounded_box(0.0, sy, -1.04, 2.82, 0.09, 0.10, 0x5E3A21, roundness=0.18)

    # Sliding timber & glowing shoji front doorway (+Z) and side lattice windows
    m.add_rounded_box(0.0, 1.12, 0.97, 0.78, 1.48, 0.08, 0x6B4226, roundness=0.16)
    for dx in (-0.18, 0.18):
        m.add_rounded_box(dx, 1.22, 1.00, 0.28, 1.06, 0.05, 0xFFE5A4, roundness=0.16, emissive_boost=1.15)
    for sx in (-0.90, 0.90):
        m.add_rounded_box(sx, 1.34, 0.98, 0.54, 0.62, 0.07, 0x5E3A21, roundness=0.18)
        m.add_rounded_box(sx, 1.34, 1.00, 0.42, 0.48, 0.05, 0xFFE6A8, roundness=0.16, emissive_boost=1.16)

    # Layered Hisui celadon-slate & dark cedar gabled roof with ridge log
    for side in (-1, 1):
        m.add_rounded_box(
            0.0, 2.48, side * 0.56,
            3.42, 0.18, 1.56,
            0x39585A, roundness=0.24, rot_x=side * 0.46,
        )
    m.add_rounded_box(0.0, 2.38, 0.0, 2.66, 0.66, 1.16, 0xE8DAC0, roundness=0.20)
    m.add_cylinder(0.0, 2.86, 0.0, 0.11, 0.11, 3.52, 0x2C3E42, segs=12, rot_z=math.pi / 2)
    for sx in (-1.68, 1.68):
        m.add_sphere(sx, 2.88, 0.0, 0.10, 0.13, 0.10, 0xDFAF4B)

    # Front porch lantern & Apricorn storage crate
    m.add_rounded_box(-0.62, 1.72, 1.16, 0.18, 0.24, 0.18, 0xFFE29A, roundness=0.28, emissive_boost=1.20)
    m.add_rounded_box(1.06, 0.52, 1.16, 0.42, 0.30, 0.34, 0x7E512F, roundness=0.20)
    m.add_sphere(1.00, 0.70, 1.16, 0.075, 0.085, 0.075, 0xD9432E)
    m.add_sphere(1.13, 0.69, 1.14, 0.070, 0.080, 0.070, 0xE49632)
    return m


# ── 10. Jubilife Craftworks & General Shop (`arceus_jubilife_shop.glb`) ───────

def build_arceus_jubilife_shop() -> ArceusMeshBuilder:
    m = ArceusMeshBuilder()
    # Stone base & timber merchant platform
    m.add_rounded_box(0.0, 0.16, 0.0, 3.36, 0.32, 2.66, 0x898377, roundness=0.18)
    m.add_rounded_box(0.0, 1.32, -0.10, 2.98, 2.02, 2.08, 0xEFE1C6, roundness=0.16)
    for sx in (-1.44, 1.44):
        for sz in (-1.08, 0.92):
            m.add_rounded_box(sx, 1.32, sz, 0.13, 2.04, 0.13, 0x5B371F, roundness=0.18)

    # Open wooden merchant counter & slanted timber front awning (+Z)
    m.add_rounded_box(0.0, 0.72, 1.04, 1.88, 0.78, 0.42, 0x8D5B34, roundness=0.20)
    m.add_rounded_box(0.0, 1.98, 1.24, 3.16, 0.12, 0.68, 0x2E4A68, roundness=0.22, rot_x=0.24)

    # Three hanging indigo Noren (のれん) curtains with golden Hisui Poké Ball crests
    for nx in (-0.64, 0.0, 0.64):
        m.add_rounded_box(nx, 1.62, 1.08, 0.54, 0.48, 0.04, 0x243B64, roundness=0.18)
        m.add_sphere(nx, 1.62, 1.11, 0.10, 0.10, 0.03, 0xE6B84E, emissive_boost=1.10)

    # Handcrafted Hisui Poké Balls & Apricorn wares displayed on the counter
    m.add_ancient_wooden_pokeball(-0.52, 1.20, 1.06, 0.095, rot_y=0.2)
    m.add_ancient_wooden_pokeball(-0.26, 1.20, 1.08, 0.095, rot_y=-0.15)
    m.add_sphere(0.36, 1.18, 1.06, 0.085, 0.095, 0.085, 0xD8412E)
    m.add_sphere(0.56, 1.18, 1.06, 0.085, 0.095, 0.085, 0xE49B34)

    # Warm upper merchant loft window + pitched ochre-terracotta & slate Hisui shop roof
    m.add_rounded_box(0.0, 2.48, 0.0, 2.44, 0.72, 1.54, 0x8A5732, roundness=0.18)
    m.add_rounded_box(0.0, 2.48, 0.78, 0.96, 0.44, 0.07, 0xFFE6A6, roundness=0.16, emissive_boost=1.16)
    for side in (-1, 1):
        m.add_rounded_box(
            0.0, 2.78, side * 0.62,
            3.54, 0.18, 1.64,
            0x36596A, roundness=0.24, rot_x=side * 0.48,
        )
    m.add_cylinder(0.0, 3.18, 0.0, 0.11, 0.11, 3.64, 0x263A46, segs=12, rot_z=math.pi / 2)
    # Tall shop guild sign pole on right corner
    m.add_cylinder(1.48, 1.48, 1.18, 0.045, 0.055, 2.44, 0x6A4124, segs=10)
    m.add_waving_banner(1.48, 1.72, 1.24, 0.36, 1.04, 0.03, 0xC63E2E, wave_amp=0.04)
    return m


# ── 11. Hisui Galaxy Expedition Hall (`arceus_galaxy_hall.glb`) ───────────────

def build_arceus_galaxy_hall() -> ArceusMeshBuilder:
    m = ArceusMeshBuilder()
    # Grand stepped granite podium + front ceremonial stair (+Z)
    m.add_rounded_box(0.0, 0.18, 0.0, 4.36, 0.36, 3.36, 0x948E82, roundness=0.18)
    m.add_rounded_box(0.0, 0.40, 0.0, 4.06, 0.16, 3.06, 0xAEA79A, roundness=0.18)
    m.add_rounded_box(0.0, 0.20, 1.74, 1.46, 0.34, 0.52, 0xA39C8F, roundness=0.18)

    # First storey: Meiji-Hisui warm kiln-brick & dark timber pilasters (Galaxy Hall homage!)
    m.add_rounded_box(0.0, 1.28, -0.06, 3.76, 1.66, 2.66, 0xA84E3B, roundness=0.15)
    # Second storey: cream hanji-plaster Survey study floor with dark cedar framing
    m.add_rounded_box(0.0, 2.58, -0.06, 3.56, 1.14, 2.48, 0xF3E8D2, roundness=0.15)
    m.add_rounded_box(0.0, 2.04, -0.06, 3.88, 0.14, 2.78, 0x5B3820, roundness=0.18)

    # Glowing arched & lattice windows across both storeys
    for wx in (-1.28, 1.28):
        m.add_rounded_box(wx, 1.32, 1.28, 0.56, 0.78, 0.08, 0xFFE5A2, roundness=0.22, emissive_boost=1.16)
        m.add_rounded_box(wx, 2.58, 1.20, 0.56, 0.58, 0.08, 0xFFE5A2, roundness=0.18, emissive_boost=1.16)
    m.add_rounded_box(0.0, 2.60, 1.20, 0.76, 0.60, 0.08, 0xFFE7AA, roundness=0.20, emissive_boost=1.18)

    # Columned entrance portico (+Z) + double oak doors + golden Arceus Survey crest
    for px in (-0.64, 0.64):
        m.add_cylinder(px, 1.28, 1.54, 0.085, 0.10, 1.64, 0x623C22, segs=12)
    m.add_rounded_box(0.0, 1.18, 1.29, 0.94, 1.42, 0.10, 0x5E3920, roundness=0.16)
    m.add_rounded_box(0.0, 2.16, 1.48, 1.68, 0.22, 0.62, 0x2F4D54, roundness=0.24)
    # Golden Arceus Celestial Crest above the portico
    m.add_cylinder(0.0, 2.46, 1.54, 0.28, 0.28, 0.08, 0xE8BC52, segs=18, rot_x=math.pi / 2, emissive_boost=1.14)
    m.add_sphere(0.0, 2.46, 1.59, 0.11, 0.11, 0.05, 0x243B64)

    # Twin billowing indigo Survey Corps banners flanking the entrance
    for bx in (-0.92, 0.92):
        m.add_waving_banner(bx, 1.46, 1.38, 0.34, 1.12, 0.028, 0x243B64, wave_amp=0.04, rot_y=bx * 0.15)

    # Tiered celadon-slate Galaxy Hall hipped roof + central clock/compass cupola & golden spire
    for side in (-1, 1):
        m.add_rounded_box(
            0.0, 3.48, side * 0.68,
            4.22, 0.20, 1.82,
            0x325258, roundness=0.24, rot_x=side * 0.44,
        )
    m.add_rounded_box(0.0, 3.92, 0.0, 1.32, 0.64, 1.12, 0xEFE3CA, roundness=0.20)
    m.add_rounded_box(0.0, 4.32, 0.0, 1.58, 0.18, 1.38, 0x3B6268, roundness=0.28)
    m.add_cylinder(0.0, 4.68, 0.0, 0.03, 0.08, 0.62, 0xE8BC52, segs=10, emissive_boost=1.15)
    m.add_sphere(0.0, 4.98, 0.0, 0.10, 0.12, 0.10, 0xF5CE64, emissive_boost=1.18)
    return m


# ── 12. Hisui Survey Medical & Resting Lodge (`arceus_medical_lodge.glb`) ─────

def build_arceus_medical_lodge() -> ArceusMeshBuilder:
    m = ArceusMeshBuilder()
    # Warm stone plinth & cedar engawa porch
    m.add_rounded_box(0.0, 0.16, 0.0, 3.42, 0.32, 2.68, 0x8F897D, roundness=0.18)
    m.add_rounded_box(0.0, 1.28, -0.06, 3.02, 1.92, 2.14, 0xF6ECDA, roundness=0.16)
    for sx in (-1.46, 1.46):
        for sz in (-1.10, 0.96):
            m.add_rounded_box(sx, 1.28, sz, 0.12, 1.94, 0.12, 0x6A4226, roundness=0.18)

    # Warm crimson-vermilion & white Hisui Medical Relief doorway curtain & Poké Ball emblem
    m.add_rounded_box(0.0, 1.16, 1.04, 0.92, 1.52, 0.08, 0x6A4226, roundness=0.16)
    m.add_rounded_box(0.0, 1.66, 1.12, 1.14, 0.42, 0.05, 0xC83E2E, roundness=0.18)
    m.add_ancient_wooden_pokeball(0.0, 2.08, 1.14, 0.16, rot_y=0.0)

    # Soothing warm-amber shoji windows + medicinal herb drying bundles under eaves
    for sx in (-0.98, 0.98):
        m.add_rounded_box(sx, 1.32, 1.04, 0.56, 0.64, 0.07, 0xFFE6A8, roundness=0.18, emissive_boost=1.18)
        m.add_rounded_box(sx, 1.88, 1.16, 0.16, 0.24, 0.16, 0x5E8F54, roundness=0.28)

    # Sweeping vermilion-tinged terracotta & celadon Hisui healing-hall roof
    for side in (-1, 1):
        m.add_rounded_box(
            0.0, 2.64, side * 0.60,
            3.64, 0.20, 1.68,
            0x9E4234, roundness=0.26, rot_x=side * 0.45,
        )
    m.add_cylinder(0.0, 3.04, 0.0, 0.12, 0.12, 3.72, 0x4A2B26, segs=12, rot_z=math.pi / 2)
    m.add_sphere(0.0, 3.22, 0.0, 0.12, 0.14, 0.12, 0xE8BC52, emissive_boost=1.14)
    return m


# ── 13. Hisui Survey Captain / Rival Residence (`arceus_rival_house.glb`) ─────

def build_arceus_rival_house() -> ArceusMeshBuilder:
    m = ArceusMeshBuilder()
    # Cut river-granite foundation & elevated hinoki front veranda (+Z entrance)
    m.add_rounded_box(0.0, 0.17, 0.0, 3.28, 0.34, 2.58, 0x858075, roundness=0.18)
    m.add_rounded_box(0.0, 0.36, 0.14, 3.14, 0.08, 2.60, 0x8E5D36, roundness=0.18)
    m.add_rounded_box(0.0, 0.15, 1.40, 0.98, 0.26, 0.38, 0x9B9589, roundness=0.20)

    # Crisp warm hanji-plaster hall with charred-zelkova structural posts & cedar wainscot
    m.add_rounded_box(0.0, 1.28, -0.06, 2.84, 1.82, 2.08, 0xF5EBDA, roundness=0.16)
    m.add_rounded_box(0.0, 0.64, -0.06, 2.88, 0.54, 2.12, 0x764A2B, roundness=0.16)
    for sx in (-1.38, -0.48, 0.48, 1.38):
        for sz in (-1.06, 0.96):
            m.add_rounded_box(sx, 1.28, sz, 0.115, 1.86, 0.115, 0x4A2E1B, roundness=0.18)
    for sy in (0.90, 2.04):
        m.add_rounded_box(0.0, sy, 0.96, 2.90, 0.09, 0.10, 0x4A2E1B, roundness=0.18)
        m.add_rounded_box(0.0, sy, -1.06, 2.90, 0.09, 0.10, 0x4A2E1B, roundness=0.18)

    # Sliding zelkova & glowing warm shoji doorway (+Z) + lattice study windows
    m.add_rounded_box(0.0, 1.15, 0.99, 0.84, 1.52, 0.08, 0x56351F, roundness=0.16)
    for dx in (-0.19, 0.19):
        m.add_rounded_box(dx, 1.24, 1.02, 0.29, 1.08, 0.05, 0xFFE6A6, roundness=0.16, emissive_boost=1.16)
    for sx in (-0.94, 0.94):
        m.add_rounded_box(sx, 1.36, 1.00, 0.56, 0.64, 0.07, 0x4A2E1B, roundness=0.18)
        m.add_rounded_box(sx, 1.36, 1.02, 0.44, 0.50, 0.05, 0xFFE7AA, roundness=0.16, emissive_boost=1.16)

    # Deep Survey Corps Indigo giwa gabled roof + front chidori entrance canopy & gold finials
    for side in (-1, 1):
        m.add_rounded_box(
            0.0, 2.56, side * 0.58,
            3.50, 0.19, 1.60,
            0x273E63, roundness=0.24, rot_x=side * 0.46,
        )
    m.add_rounded_box(0.0, 2.44, 0.0, 2.74, 0.68, 1.18, 0xEFE3CB, roundness=0.20)
    m.add_cylinder(0.0, 2.94, 0.0, 0.115, 0.115, 3.60, 0x1D2D48, segs=12, rot_z=math.pi / 2)
    for sx in (-1.72, 1.72):
        m.add_sphere(sx, 2.96, 0.0, 0.105, 0.135, 0.105, 0xE8BC52, emissive_boost=1.12)

    # Front porch canopy & golden Survey Corps emblem plaque over doorway
    m.add_rounded_box(0.0, 2.06, 1.24, 1.36, 0.13, 0.52, 0x2F4B75, roundness=0.24, rot_x=0.22)
    m.add_rounded_box(0.0, 2.24, 1.08, 0.46, 0.28, 0.10, 0xE5B74E, roundness=0.24, emissive_boost=1.10)

    # Survey Corps indigo banner on left veranda + glowing paper lantern & training dummy post on right
    m.add_waving_banner(-1.26, 1.44, 1.16, 0.32, 0.96, 0.026, 0x233A62, wave_amp=0.04, rot_y=-0.16)
    m.add_rounded_box(0.66, 1.76, 1.18, 0.18, 0.25, 0.18, 0xFFE39C, roundness=0.28, emissive_boost=1.20)
    m.add_ancient_wooden_pokeball(1.10, 0.52, 1.18, 0.11, rot_y=-0.3)
    return m


# ── Legends: Arceus Title Screen Key Art Remaster (`public/assets/title/`) ────

def _rgb_to_hsv_np(rgb: np.ndarray) -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Vectorized RGB (0..1) -> HSV (H in 0..360, S in 0..1, V in 0..1)."""
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    cmax = np.maximum(np.maximum(r, g), b)
    cmin = np.minimum(np.minimum(r, g), b)
    delta = cmax - cmin

    h = np.zeros_like(cmax)
    mask = delta > 1e-6
    rm = mask & (cmax == r)
    gm = mask & (cmax == g) & ~rm
    bm = mask & ~rm & ~gm
    h[rm] = (60.0 * ((g[rm] - b[rm]) / delta[rm])) % 360.0
    h[gm] = 60.0 * ((b[gm] - r[gm]) / delta[gm] + 2.0)
    h[bm] = 60.0 * ((r[bm] - g[bm]) / delta[bm] + 4.0)

    s = np.where(cmax > 1e-6, delta / np.maximum(cmax, 1e-6), 0.0)
    return h, s, cmax


def _smoothstep_np(e0: float | np.ndarray, e1: float | np.ndarray, x: np.ndarray) -> np.ndarray:
    diff = e1 - e0
    denom = np.where(diff >= 0, np.maximum(1e-5, diff), np.minimum(-1e-5, diff))
    t = np.clip((x - e0) / denom, 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def remaster_single_opening_art(src_rgb_u8: np.ndarray, washi_path: Path, is_korean: bool) -> np.ndarray:
    """
    Transform the dark purple cyberpunk night key art (`1536x1024`) into a sunlit
    Pokémon Legends: Arceus Hisui Golden-Dawn Ukiyo-e Sumi-Watercolor & Cloud-Sea
    illustration while gilding the crisp Korean/English logo in Celestial Gold,
    Washi Ivory, Sumi-Ink & Hisui Vermilion Lacquer.
    """
    from collections import deque
    from PIL import Image, ImageFilter

    h_px, w_px, _ = src_rgb_u8.shape
    rgb = src_rgb_u8.astype(np.float32) / 255.0
    H, S, V = _rgb_to_hsv_np(rgb)
    lum = 0.2126 * rgb[..., 0] + 0.7152 * rgb[..., 1] + 0.0722 * rgb[..., 2]
    lum_blur = (
        np.asarray(
            Image.fromarray(np.clip(lum * 255.0, 0, 255).astype(np.uint8), mode="L").filter(
                ImageFilter.GaussianBlur(radius=3.5)
            ),
            dtype=np.float32,
        )
        / 255.0
    )

    yy = np.linspace(0.0, 1.0, h_px, dtype=np.float32)[:, None]
    xx = np.linspace(0.0, 1.0, w_px, dtype=np.float32)[None, :]
    py = np.arange(h_px, dtype=np.float32)[:, None]
    px = np.arange(w_px, dtype=np.float32)[None, :]

    # 1. Violet/indigo color-cast mask: targets purple sky, clouds, castle, water, crystals & purple letter fill
    hue_dist = np.abs(((H - 268.0 + 180.0) % 360.0) - 180.0)
    violet_hue = _smoothstep_np(64.0, 24.0, hue_dist)
    violet_sat = _smoothstep_np(0.08, 0.28, S)
    violet_w = violet_hue * violet_sat

    # 2. Extract exact Logo Mask (`"포켓몬스터 스트링"` / `"POKEMONSTER STRING"`)
    #    Constrain ROI tightly to the upper logo banner + right-hand star/needle emblem so pine trees are never touched.
    main_box = (py >= 52) & (py <= 360) & (px >= (235 if is_korean else 168)) & (px <= 1445)
    sub_box = (py >= 275) & (py <= (508 if is_korean else 452)) & (px >= (520 if is_korean else 415)) & (px <= (1055 if is_korean else 1105))
    in_logo_box = main_box | sub_box
    spire_cut = (px >= 745) & (px <= 855) & (py >= (470 if is_korean else 414))
    black_outline = in_logo_box & (~spire_cut) & (rgb[..., 2] < 0.09) & (V < 0.10)

    outline_img = Image.fromarray((black_outline.astype(np.uint8) * 255), mode="L")
    closed_outline = outline_img.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.MinFilter(5))
    closed_np = np.asarray(closed_outline) > 127

    roi_y0, roi_y1, roi_x0, roi_x1 = 48, 514, 160, 1455
    sub_wall = closed_np[roi_y0:roi_y1, roi_x0:roi_x1]
    rh, rw = sub_wall.shape
    visited = np.zeros((rh, rw), dtype=bool)
    q: deque[Tuple[int, int]] = deque()
    for x0 in range(rw):
        if not sub_wall[0, x0]:
            visited[0, x0] = True
            q.append((0, x0))
        if not sub_wall[rh - 1, x0]:
            visited[rh - 1, x0] = True
            q.append((rh - 1, x0))
    for y0 in range(rh):
        if not sub_wall[y0, 0]:
            visited[y0, 0] = True
            q.append((y0, 0))
        if not sub_wall[y0, rw - 1]:
            visited[y0, rw - 1] = True
            q.append((y0, rw - 1))
    while q:
        cy_i, cx_i = q.popleft()
        for ny_i, nx_i in ((cy_i - 1, cx_i), (cy_i + 1, cx_i), (cy_i, cx_i - 1), (cy_i, cx_i + 1)):
            if 0 <= ny_i < rh and 0 <= nx_i < rw and not visited[ny_i, nx_i] and not sub_wall[ny_i, nx_i]:
                visited[ny_i, nx_i] = True
                q.append((ny_i, nx_i))

    logo_hull = np.zeros((h_px, w_px), dtype=bool)
    logo_hull[roi_y0:roi_y1, roi_x0:roi_x1] = ~visited
    # Close the open right vertical stroke of Korean '터' where the star-ring intersects the black outline
    teo_patch = (
        (py >= 142) & (py <= 298) & (px >= 1142) & (px <= 1230) & (V > 0.42) & (S > 0.40)
        if is_korean
        else np.zeros((h_px, w_px), dtype=bool)
    )
    star_flare = (py >= 158) & (py <= 298) & (px >= 1160) & (px <= 1442) & ((V > 0.58) | ((rgb[..., 2] < 0.09) & (V < 0.10) & (py <= 282)))
    logo_mask_raw = (logo_hull | teo_patch | star_flare).astype(np.uint8) * 255
    logo_soft = np.asarray(Image.fromarray(logo_mask_raw, mode="L").filter(ImageFilter.GaussianBlur(radius=1.2)), dtype=np.float32) / 255.0

    # ── A. Box-Free Continuous Hisui Golden-Dawn & Sumi-Watercolor World Grade ──
    # Zero spatial boxes or hard cutoffs: every transition is driven smoothly by pixel
    # color physics (`B - G` sky-indigo excess, luminance `lum`, saturation `S`) + soft dawn radial light!
    dx_sun = (px - 804.0) / float(w_px)
    dy_sun = (py - 435.0) / float(h_px)
    r_sun = np.hypot(dx_sun * 1.12, dy_sun * 1.38)
    dawn_core = np.exp(-(r_sun / 0.30) ** 2)
    dawn_wide = np.exp(-(r_sun / 0.68) ** 2)

    # Pure per-pixel royal-blue/violet sky excess (`B - G` is 75..130 in sky/clouds, <= 28 in dark pines, hair & coats!)
    bg_excess = (rgb[..., 2] - rgb[..., 1]) * 255.0
    sky_atmosphere = _smoothstep_np(34.0, 92.0, bg_excess) * (1.0 - _smoothstep_np(0.54, 0.74, yy))

    # Hisui sky watercolor gradient: deep celadon-indigo zenith -> celadon-jade mid -> warm apricot-gold dawn horizon
    c_zenith = np.array([0.20, 0.39, 0.54], dtype=np.float32)
    c_mid_sky = np.array([0.44, 0.64, 0.70], dtype=np.float32)
    c_horizon = np.array([0.93, 0.79, 0.55], dtype=np.float32)
    c_sun_gold = np.array([1.00, 0.92, 0.70], dtype=np.float32)

    sky_t1 = _smoothstep_np(0.0, 0.38, yy)
    sky_t2 = _smoothstep_np(0.26, 0.64, yy)
    sky_wash = c_zenith * (1.0 - sky_t1)[..., None] + c_mid_sky * sky_t1[..., None]
    sky_wash = sky_wash * (1.0 - sky_t2)[..., None] + c_horizon * sky_t2[..., None]
    sky_wash = sky_wash * (1.0 - 0.52 * dawn_wide[..., None]) + c_sun_gold * (0.52 * dawn_wide[..., None])

    # Subtle Ukiyo-e swirling cloud ribbons modulated smoothly by `sky_atmosphere`
    u_ang = xx * 2.0 * math.pi
    cloud_wave = 0.5 + 0.24 * np.sin(u_ang * 3.0 + yy * 8.5) + 0.16 * np.cos(u_ang * 5.0 - yy * 6.0)
    cloud_ribbon = np.exp(-((yy - (0.23 + 0.09 * np.sin(u_ang * 2.0 + 0.6))) / 0.065) ** 2) * _smoothstep_np(0.45, 0.78, cloud_wave)
    cloud_ribbon += 0.70 * np.exp(-((yy - (0.41 + 0.07 * np.cos(u_ang * 3.0 - 0.4))) / 0.055) ** 2) * _smoothstep_np(0.42, 0.76, cloud_wave)
    cloud_ribbon = np.clip(cloud_ribbon, 0.0, 1.0) * sky_atmosphere

    # Base continuous 3-stop Hisui Sumi-Watercolor ramp for ALL violet pixels (monotonic in `lum` -> zero silhouette inversion!)
    fg_zone = _smoothstep_np(0.68, 0.85, yy)
    water_zone = _smoothstep_np(0.71, 0.77, yy) * (1.0 - _smoothstep_np(0.89, 0.95, yy)) * np.exp(-((xx - 0.50) / 0.28) ** 2)

    c_shadow_upper = np.array([0.11, 0.18, 0.25], dtype=np.float32)
    c_shadow_lower = np.array([0.11, 0.14, 0.14], dtype=np.float32)
    c_shadow = c_shadow_upper * (1.0 - fg_zone)[..., None] + c_shadow_lower * fg_zone[..., None]

    c_mid_landscape = (
        np.array([0.30, 0.50, 0.53], dtype=np.float32) * (1.0 - 0.55 * dawn_wide[..., None])
        + np.array([0.78, 0.64, 0.42], dtype=np.float32) * (0.55 * dawn_wide[..., None])
    )
    c_mid_water = np.array([0.24, 0.56, 0.62], dtype=np.float32)
    c_mid_tumble = np.array([0.86, 0.49, 0.24], dtype=np.float32)
    c_mid = c_mid_landscape * (1.0 - fg_zone[..., None]) + (
        np.array([0.35, 0.44, 0.33], dtype=np.float32) * (1.0 - _smoothstep_np(0.28, 0.62, S)[..., None])
        + c_mid_tumble * _smoothstep_np(0.28, 0.62, S)[..., None]
    ) * fg_zone[..., None]
    c_mid = c_mid * (1.0 - water_zone[..., None]) + c_mid_water * water_zone[..., None]

    c_high_gold = np.array([1.00, 0.89, 0.58], dtype=np.float32)
    c_high_ivory = np.array([1.00, 0.97, 0.86], dtype=np.float32)

    t_mid = _smoothstep_np(0.04, 0.38, lum)
    t_high = _smoothstep_np(0.36, 0.76, lum)
    t_spec = _smoothstep_np(0.74, 0.96, lum)

    continuous_hisui = c_shadow * (1.0 - t_mid)[..., None] + c_mid * t_mid[..., None]
    continuous_hisui = continuous_hisui * (1.0 - t_high[..., None]) + c_high_gold * t_high[..., None]
    continuous_hisui = continuous_hisui * (1.0 - t_spec[..., None]) + c_high_ivory * t_spec[..., None]

    sky_target = (
        sky_wash * (0.58 + 0.46 * np.power(np.clip(lum, 0.0, 1.0), 0.68)[..., None])
        + np.array([1.0, 0.95, 0.82], dtype=np.float32) * (0.18 * cloud_ribbon[..., None])
        + c_high_gold * (np.clip(lum - 0.36, 0.0, 1.0)[..., None] * (0.75 + 0.50 * dawn_core[..., None]))
    )
    sky_blend = np.clip(sky_atmosphere * (0.76 + 0.24 * dawn_wide), 0.0, 0.94)
    hisui_violet_target = continuous_hisui * (1.0 - sky_blend[..., None]) + sky_target * sky_blend[..., None]

    world_rgb = rgb * (1.0 - violet_w[..., None]) + hisui_violet_target * violet_w[..., None]

    # Warm golden morning rim-light kiss on non-violet foreground characters & cliffs
    char_rim = (1.0 - violet_w) * _smoothstep_np(0.46, 0.58, yy) * _smoothstep_np(0.08, 0.28, lum)
    world_rgb = world_rgb * (1.0 + np.array([0.09, 0.05, -0.03], dtype=np.float32) * char_rim[..., None])

    # Subtle Washi / Hanji mulberry paper fiber texture
    if washi_path.exists():
        washi_arr = np.asarray(Image.open(washi_path).convert("RGB"), dtype=np.float32) / 255.0
        wh, ww, _ = washi_arr.shape
        tiled_washi = np.tile(washi_arr, (math.ceil(h_px / wh), math.ceil(w_px / ww), 1))[:h_px, :w_px, :]
        grain_delta = (tiled_washi[..., 0:1] - 0.94) * 0.58
        paper_strength = (0.22 + 0.45 * sky_blend)[..., None]
        world_rgb = np.clip(world_rgb + grain_delta * paper_strength, 0.0, 1.0)

    # ── B. Gilded Legends: Arceus Title Logo (`"포켓몬스터 스트링"` / `"POKEMONSTER STRING"`) ──
    sub_split = _smoothstep_np(306.0, 324.0, py)

    lt1 = _smoothstep_np(0.20, 0.48, V)
    lt2 = _smoothstep_np(0.58, 0.90, V)
    c_gold_deep = np.array([0.68, 0.44, 0.12], dtype=np.float32)
    c_gold_mid = np.array([0.95, 0.74, 0.26], dtype=np.float32)
    c_gold_ivory = np.array([1.00, 0.97, 0.82], dtype=np.float32)
    gold_fill = c_gold_deep * (1.0 - lt1)[..., None] + c_gold_mid * lt1[..., None]
    gold_fill = gold_fill * (1.0 - lt2[..., None]) + c_gold_ivory * lt2[..., None]

    vt1 = _smoothstep_np(0.20, 0.54, V)
    vt2 = _smoothstep_np(0.72, 0.95, V)
    c_verm_deep = np.array([0.48, 0.10, 0.08], dtype=np.float32)
    c_verm_mid = np.array([0.84, 0.21, 0.16], dtype=np.float32)
    c_verm_ivory = np.array([1.00, 0.84, 0.52], dtype=np.float32)
    verm_fill = c_verm_deep * (1.0 - vt1)[..., None] + c_verm_mid * vt1[..., None]
    verm_fill = verm_fill * (1.0 - vt2[..., None]) + c_verm_ivory * vt2[..., None]

    letter_target = gold_fill * (1.0 - sub_split[..., None]) + verm_fill * sub_split[..., None]

    logo_rgb = rgb * (1.0 - violet_w[..., None]) + letter_target * violet_w[..., None]
    sumi_ink_shield = _smoothstep_np(0.25, 0.13, V)
    c_sumi_border = np.array([0.07, 0.09, 0.14], dtype=np.float32)
    logo_rgb = logo_rgb * (1.0 - sumi_ink_shield[..., None]) + c_sumi_border * sumi_ink_shield[..., None]

    halo_mask = np.asarray(
        Image.fromarray(logo_mask_raw, mode="L").filter(ImageFilter.MaxFilter(15)).filter(ImageFilter.GaussianBlur(radius=18)),
        dtype=np.float32,
    ) / 255.0
    world_rgb = world_rgb * (1.0 - 0.20 * halo_mask[..., None]) + np.array([1.0, 0.94, 0.78], dtype=np.float32) * (0.20 * halo_mask[..., None])

    final_rgb = np.clip(world_rgb * (1.0 - logo_soft[..., None]) + logo_rgb * logo_soft[..., None], 0.0, 1.0)
    return np.clip(final_rgb * 255.0 + 0.5, 0, 255).astype(np.uint8)


def remaster_hisui_opening_key_art(washi_path: Path) -> None:
    """
    Idempotently remasters `pokemon-string-opening-ko.png` and `pokemon-string-opening-en.png`
    from cached clean originals in `blender/source_title_art/` so repeated runs of
    `npm run blender:arceus` never degrade quality.
    """
    try:
        from PIL import Image
    except ImportError:
        print("[arceus-title] PIL not available in active python3; skipping opening key-art remaster.")
        return

    title_dir = PROJECT_ROOT / "public" / "assets" / "title"
    backup_dir = PROJECT_ROOT / "blender" / "source_title_art"
    backup_dir.mkdir(parents=True, exist_ok=True)

    targets = [
        ("pokemon-string-opening-ko.png", True),
        ("pokemon-string-opening-en.png", False),
    ]
    for fname, is_ko in targets:
        live_path = title_dir / fname
        orig_cache = backup_dir / f"{fname}.orig.png"
        if not live_path.exists():
            continue
        if not orig_cache.exists():
            orig_cache.write_bytes(live_path.read_bytes())

        src_u8 = np.asarray(Image.open(orig_cache).convert("RGB"), dtype=np.uint8)
        remastered_u8 = remaster_single_opening_art(src_u8, washi_path, is_korean=is_ko)
        Image.fromarray(remastered_u8, mode="RGB").save(live_path, format="PNG", optimize=True)
        print(f"[arceus-title] Remastered {live_path.relative_to(PROJECT_ROOT)} ({live_path.stat().st_size:,} B)")


# ── Optional Interactive Blender (bpy) Project Builder ────────────────────────

def maybe_save_blender_project() -> None:
    """When invoked inside Blender (`bpy`), assemble the Hisui Sumi-Watercolor `.blend` project."""
    try:
        import bpy  # type: ignore
    except ImportError:
        return

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.use_freestyle = True
    if scene.view_layers:
        scene.view_layers[0].use_freestyle = True

    # Build a reusable Hisui Sumi-Watercolor node material in the .blend file
    mat = bpy.data.materials.new(name="Hisui_SumiWatercolor_Cel")
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    bsdf = nodes.get("Principled BSDF")
    if bsdf is not None:
        if "Roughness" in bsdf.inputs:
            bsdf.inputs["Roughness"].default_value = 0.64
        if "Sheen Weight" in bsdf.inputs:
            bsdf.inputs["Sheen Weight"].default_value = 0.22

    placements = [
        ("arceus_base_camp.glb", (-6.2, 0.0, 0.0)),
        ("arceus_fast_travel_flag.glb", (-3.8, 0.0, 0.0)),
        ("arceus_apricorn_tumblestone.glb", (-1.8, 0.0, 0.0)),
        ("arceus_wooden_pokeball_shrine.glb", (0.2, 0.0, 0.0)),
        ("arceus_hisui_pokeball.glb", (2.0, 0.0, 0.0)),
        ("arceus_celestica_ruin_pillar.glb", (3.8, 0.0, 0.0)),
        ("arceus_wardens_watchtower.glb", (6.2, 0.0, 0.0)),
        ("arceus_jubilife_village_gate.glb", (9.6, 0.0, 0.0)),
        ("arceus_rival_house.glb", (-9.2, 5.5, 0.0)),
        ("arceus_jubilife_house.glb", (-5.0, 5.5, 0.0)),
        ("arceus_jubilife_shop.glb", (-0.5, 5.5, 0.0)),
        ("arceus_medical_lodge.glb", (4.0, 5.5, 0.0)),
        ("arceus_galaxy_hall.glb", (9.2, 5.5, 0.0)),
    ]
    for fname, loc in placements:
        glb_path = ARCEUS_GLB_DIR / fname
        if not glb_path.exists():
            continue
        bpy.ops.import_scene.gltf(filepath=str(glb_path))
        for obj in bpy.context.selected_objects:
            obj.location = (obj.location.x + loc[0], obj.location.y + loc[1], obj.location.z + loc[2])
            if obj.type == "MESH":
                bev = obj.modifiers.new(name="HisuiSoftBevel", type="BEVEL")
                bev.width = 0.007
                bev.segments = 2

    BLEND_OUT.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND_OUT))
    print(f"[bpy] Saved interactive Legends: Arceus Blender scene -> {BLEND_OUT}")


def main() -> None:
    ARCEUS_GLB_DIR.mkdir(parents=True, exist_ok=True)
    TEXTURES3D_DIR.mkdir(parents=True, exist_ok=True)

    props = [
        ("arceus_base_camp.glb", "ArceusBaseCamp", build_arceus_base_camp, 0.64, 0.03),
        ("arceus_fast_travel_flag.glb", "ArceusFastTravelFlag", build_arceus_fast_travel_flag, 0.60, 0.03),
        ("arceus_apricorn_tumblestone.glb", "ArceusApricornTumblestone", build_arceus_apricorn_tumblestone, 0.56, 0.04),
        ("arceus_wooden_pokeball_shrine.glb", "ArceusWoodenPokeballShrine", build_arceus_wooden_pokeball_shrine, 0.54, 0.06),
        ("arceus_wardens_watchtower.glb", "ArceusWardensWatchtower", build_arceus_wardens_watchtower, 0.64, 0.03),
        ("arceus_hisui_pokeball.glb", "ArceusHisuiPokeball", build_arceus_hisui_pokeball, 0.44, 0.10),
        ("arceus_celestica_ruin_pillar.glb", "ArceusCelesticaRuinPillar", build_arceus_celestica_ruin_pillar, 0.68, 0.04),
        ("arceus_jubilife_village_gate.glb", "ArceusJubilifeVillageGate", build_arceus_jubilife_village_gate, 0.64, 0.03),
        ("arceus_jubilife_house.glb", "ArceusJubilifeHouse", build_arceus_jubilife_house, 0.64, 0.03),
        ("arceus_rival_house.glb", "ArceusRivalHouse", build_arceus_rival_house, 0.62, 0.04),
        ("arceus_jubilife_shop.glb", "ArceusJubilifeShop", build_arceus_jubilife_shop, 0.62, 0.04),
        ("arceus_galaxy_hall.glb", "ArceusGalaxyHall", build_arceus_galaxy_hall, 0.60, 0.06),
        ("arceus_medical_lodge.glb", "ArceusMedicalLodge", build_arceus_medical_lodge, 0.62, 0.04),
    ]
    for fname, title, builder, rough, metal in props:
        out_p = ARCEUS_GLB_DIR / fname
        builder().export_glb(out_p, title, roughness=rough, metallic=metal)
        print(f"[arceus-glb] Built {out_p.relative_to(PROJECT_ROOT)} ({out_p.stat().st_size:,} B)")

    horizon_png = TEXTURES3D_DIR / "arceus_ukiyoe_horizon.png"
    generate_ukiyoe_horizon_png(horizon_png)
    print(f"[arceus-tex] Built {horizon_png.relative_to(PROJECT_ROOT)} ({horizon_png.stat().st_size:,} B)")

    washi_png = TEXTURES3D_DIR / "arceus_washi_grain.png"
    generate_washi_grain_png(washi_png)
    print(f"[arceus-tex] Built {washi_png.relative_to(PROJECT_ROOT)} ({washi_png.stat().st_size:,} B)")

    remaster_hisui_opening_key_art(washi_png)
    maybe_save_blender_project()


if __name__ == "__main__":
    main()
