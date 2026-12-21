# 포켓몬스터 스트링 → Unreal Engine 5.9 이식 계획

이 문서는 웹(Phaser + Three.js) 버전의 포켓몬스터 스트링을 Unreal Engine 5.9로 옮기기 위한 실행 계획입니다.
로컬 Mac에서 Claude Code를 실행해 `unreal-5-9` 스킬(`.claude/skills/unreal-5-9`)과 함께 단계별로 진행하는 것을 전제로 합니다.

- 웹 게임 원본: `phaser-game/` (계속 웹 버전의 기준이 됨, 이식 중에도 수정하지 않음)
- 이식 자료: `unreal_port/`
  - `PORT_PLAN.md`: 이 문서
  - `tools/convert_for_unreal.sh`: 웹용 GLB(Draco + WebP)를 Unreal용 GLB(비압축 메시 + PNG)로 변환
  - `assets/creatures/`: 버티컬 슬라이스 포켓몬 15종 (변환 완료)
  - `assets/buildings/`: 소올 시티 건물 GLB (변환 완료)
  - `assets/levels/`: 웹 게임 3D 화면을 그대로 내보낸 디오라마 GLB (소올 시티, 1번 도로, 포켓몬센터)
  - `data/`: 타일 레이아웃 JSON, 종족 데이터 JSON, 슬라이스 로스터
- Unreal 프로젝트 위치(권장): `~/Documents/PokemonKorea/Unreal/PokemonString/`
  - 용량이 크므로 이 레포에 커밋하지 않습니다(`.gitignore`에 `Unreal/` 추가). 필요하면 별도 레포나 Git LFS를 씁니다.
  - `unreal_port/assets/`도 생성물이라 커밋하지 않습니다(변환 스크립트로 언제든 다시 만들 수 있음).

---

## 1. 목표와 범위

"AAA급 3D 오픈월드"를 최종 방향으로 두되, 첫 목표는 **버티컬 슬라이스 1개**를 끝까지 완성하는 것입니다.
슬라이스에서 이동, 카메라, 동행, 배틀, UI, 사운드, 패키징까지 한 번 관통해야 나머지 도시와 도로를 같은 파이프라인으로 늘릴 수 있습니다.

### 버티컬 슬라이스: "소올 시티 데모"

| 항목 | 내용 | 웹 원본 |
|---|---|---|
| 맵 1 | 소올 시티(수도), 64 × 84 타일 | `src/scenes/CapitolCityScene.ts` |
| 맵 2 | 1번 도로, 26 × 80 타일, 풀숲 야생 조우 | `src/scenes/RouteScene.ts` |
| 실내 | 소올 시티 포켓몬센터(회복) | `src/scenes/CapitolPCScene.ts` |
| 이동 | 3인칭 걷기/달리기, 파트너 포켓몬 동행 | `CapitolCityScene` 이동 코드, `engine3d/FollowerPath.ts` |
| 배틀 | 야생 배틀(턴제, 기술 4개, 데미지 공식, HP 바) | `src/scenes/WildBattleScene.ts`, `engine3d/BattleMirror.ts` |
| 포켓몬 | 스타팅 계열 7종 + 1번 도로 오리지널 야생 8종 = 15종 | `data/roster_slice.json` |
| UI | 대화창, 배틀 메뉴, 한국어/영어 | `src/ui/DialogBox.ts`, `src/data/ko_strings.ts` |
| 사운드 | 도시 BGM, 배틀 BGM, 기본 효과음 | `public/assets/bgm/` |
| 빌드 | macOS 패키지(Apple Silicon) | 스킬 `references/packaging.md` |

슬라이스에서 **하지 않는 것**: 포획, 진화, 체육관, 스토리 컷신, 세이브 이전, 웹/모바일 빌드, 공식(전국도감) 포켓몬.

> 1번 도로 야생 테이블에는 꼬마돌, 알통몬, 피카츄, 애버라스 같은 공식 포켓몬이 섞여 있습니다.
> Unreal 빌드는 패키지 형태로 배포될 수 있으므로 공식 포켓몬은 제외하고, 오리지널 종족만 씁니다.

---

## 2. 단위, 축, 카메라 (웹 → Unreal 환산표)

| 항목 | 웹 게임 | Unreal |
|---|---|---|
| 타일 | 32px = 1 타일 = Three.js 1 유닛 (`TerrainBuilder.ts` `PX = 32`) | 1 타일 = **100 cm** (glTF 1 m → 100 cm, 임포트 스케일 1.0) |
| 좌표 | 타일 (col, row), row가 남쪽으로 증가; Three.js x = col, z = row | X = col × 100, Y = row × 100 (glTF +Z → Unreal +Y). 실제 값은 S2에서 측정해 확정 |
| 걷기 속도 | 120 px/s = 3.75 타일/s | MaxWalkSpeed **375 cm/s** |
| 달리기 | 260 px/s = 8.1 타일/s | **810 cm/s** |
| 자전거 | `data/Bike.ts` `BIKE_SPEED` | 같은 방식으로 환산 |
| 필드 카메라 | 플레이어 기준 뒤 6.05, 위 8.45, 시선 앞 1.12, FOV 40 (`engine3d/CameraRig.ts`) | SpringArm 길이 약 1040 cm, 피치 약 −50°, FOV 40으로 시작 |
| 실내 카메라 | 뒤 5.35, 위 6.45, FOV 39 | SpringArm 약 845 cm, 피치 약 −48° |
| 배틀 카메라 | 위치 (−2.42, 2.90, 6.32) → 시선 (0.22, 0.48, −0.60), FOV 40, 좌우 흔들림 ±0.48 | 같은 값을 ×100 해 CineCamera로 재현 |
| 시간대 | `engine3d/TimeOfDay.ts` 키프레임(아침/낮/노을/밤) | DirectionalLight 각도, SkyAtmosphere, 노출 커브로 재현 |
| 포켓몬 방향 | 모델 정면이 +Z. 일부는 `models3d/manifest.json`의 `rotY`로 보정 | 임포트 후 정면 측정, `rotY`는 Yaw 보정값으로 그대로 사용 |

---

## 3. 시스템 대응표

| 웹 게임 모듈 | Unreal 대응 |
|---|---|
| Phaser Scene(도시, 도로, 실내) | 레벨(`L_CapitolCity`, `L_Route1`, `L_CapitolPC`) + 레벨 전환(Open Level, 이후 World Partition 검토) |
| 타일 맵 `map[row][col]` + `SOLID_C` | `data/*.layout.json` → 에디터 Python이 바닥, 벽, 콜리전을 스폰. 런타임은 일반 콜리전 |
| `OverworldMirror` (2D 상태를 3D로 그리는 계층) | 필요 없음. Unreal 레벨이 곧 화면 |
| 건물 GLB 배치(`PropModels.ts`, `props.json`) | 정적 메시 액터. 처음에는 디오라마를 레퍼런스로 깔고 위치를 맞춤 |
| 플레이어 `CharacterModel.ts` (코드로 만든 치비 캐릭터) | **새로 만들어야 함**: 리깅된 캐릭터 GLB(Higgsfield/Meshy 리그 또는 Mixamo) + AnimBlueprint 또는 C++ 애니메이션 |
| 동행 `OverworldCompanion.ts`, `FollowerPath.ts` | C++ `UFollowerComponent`(플레이어 경로 기록 → 일정 거리 뒤를 따라감) |
| 포켓몬 모션 `CreatureAnimator.ts` (정적 메시를 코드로 흔드는 방식) | 정적 메시 + C++ 절차적 바운스/기울기. 리깅은 슬라이스 이후 |
| `PartySystem`, `registry` 플래그 | `UGameInstanceSubsystem`(파티, 플래그) + `USaveGame` |
| `WildBattleScene` 턴 로직 | 배틀 전용 GameMode + C++ 상태머신(intro → playerAction → resolve → end) |
| 데미지 공식, 상성, 기술 데이터 | `data/species.json` → DataTable, 공식은 C++로 직역 |
| `BattleArenaThemes.ts`, `BattleGeography.ts` | 배틀 레벨 1개 + 테마별 서브레벨(초원, 해안, 설원) |
| `MoveFX3D.ts` 기술 연출 | Niagara 이펙트(타입별 기본 6종부터) |
| `DialogBox`, 배틀 메뉴, HUD | 캔버스 HUD 또는 UMG(스킬 `references/hud-and-input.md`) + 한국어 폰트(Noto Sans CJK KR) |
| `i18n` (`t(en, ko, ja)`) | String Table(ko/en) |
| BGM `systems/Music.ts` | Sound Cue + 레벨별 앰비언트 BGM, 배틀 진입 시 교체 |

---

## 4. 단계별 진행 (각 단계의 "증명"이 확인되면 다음 단계로)

스킬의 "The order that worked"를 이 게임에 맞춘 순서입니다.

| 단계 | 할 일 | 증명(스크립트로 확인할 것) | 스킬 참고 |
|---|---|---|---|
| S0 프로젝트와 MCP | C++ 템플릿으로 `PokemonString.uproject` 생성. `ModelContextProtocol`, `AllToolsets`, `PythonScriptPlugin`, `Interchange`(기본) 활성화. 에디터 콘솔에서 `ModelContextProtocol.GenerateClientConfig ClaudeCode`로 `.mcp.json` 생성 | `python3 .claude/skills/unreal-5-9/scripts/uemcp.py info`가 프로젝트 이름을 반환 | `setup-and-lifecycle.md` |
| S1 그레이박스 | `CapitolCityScene.layout.json`의 타일을 박스로 스폰(도로/인도/물/건물/나무 색 구분, 건물·물·벽은 콜리전). 플레이어 Character, 입력마다 콘솔 변수 쌍(`ps.MoveX` 등). SpringArm 카메라 | 시뮬레이션 키로 2초 걸었을 때 750 cm ± 5% 이동. 건물 타일 앞에서 멈춤 | `drivable-game.md`, `editor-python.md` |
| S2 에셋 테스트 레벨 | `assets/creatures/*.glb` 15종, `assets/buildings/*.glb` 임포트. 오빗 뷰어로 크기와 정면 측정. `rotY` 보정 확인 | 종족별 높이(cm), 정면 방향 표 기록. 텍스처가 회색이 아닌지 패키지 빌드에서도 확인 | `import-and-materials.md` |
| S3 실제 소올 시티 | 디오라마(`assets/levels/CapitolCityScene.diorama.glb`)를 레퍼런스로 깔고 그레이박스를 실제 건물과 소품으로 교체. 랜드마크(궁궐, 타워, 박물관, 소올역) 배치. 조명과 하늘, 노을 프리셋 | 디오라마와 같은 카메라에서 찍은 캡처 비교. 레벨 출구로 1번 도로 진입 | `capture-and-recording.md` |
| S4 파트너 동행 | 파티 1번 포켓몬이 따라다님(경로 추적, 일정 간격). 걷기 바운스 | 30초 자동 걷기 동안 플레이어와 파트너 간격 로그가 1.2~2.0 m 유지 | `animation.md` |
| S5 1번 도로와 조우 | 풀숲 타일에서 걸음 수 기반 조우(웹: 8~15걸음 후 걸음당 20%) | 콘솔 변수로 조우 강제 → 배틀 레벨 진입 | `drivable-game.md` |
| S6 배틀 | 배틀 레벨, 등장 연출, 메뉴(싸운다/가방/포켓몬/도망), 기술 4개, 데미지와 상성, HP 바, 승리/도망 후 복귀 | 12개 이상의 데미지·상성 케이스 자동 검증. 컴퓨터가 양쪽을 플레이하는 배틀이 끝까지 진행 | `drivable-game.md`, `hud-and-input.md` |
| S7 포켓몬센터 | 실내 레벨(`CapitolPCScene.diorama.glb` 레퍼런스), 간호사 대화로 회복 | 회복 후 파티 HP 최대치 | `editor-python.md` |
| S8 UI와 사운드 | 대화창, 한국어 폰트, 도시/배틀 BGM, 효과음 | 그려진 문자열 로그, 녹음 파형에 이벤트 위치마다 소리 | `hud-and-input.md`, `sound.md` |
| S9 Mac 패키지 | Development → Shipping 빌드 | 패키지 실행 스크린샷과 로그(에디터와 같은 색, 밝기) | `packaging.md` |

S3가 끝나면 바로 S9의 첫 패키지 빌드를 한 번 돌려 보세요. 스킬 저자 경험상 에디터에서는 안 보이던 "패키지에서만 회색인 메시"나 "어두운 화면" 문제가 여기서 처음 드러납니다.

---

## 5. 에셋 메모

- **압축 형식**: 웹용 GLB는 Draco 메시 압축과 WebP 텍스처를 씁니다. Unreal Interchange가 읽도록 `tools/convert_for_unreal.sh`로 비압축 메시 + PNG로 바꿉니다. 웹 원본(`phaser-game/public/assets`)은 그대로 둡니다.
  ```bash
  # 예: 모든 포켓몬을 변환 (약 380개, 수 GB가 될 수 있음)
  cd ~/Documents/PokemonKorea
  unreal_port/tools/convert_for_unreal.sh unreal_port/assets/creatures phaser-game/public/assets/models3d/<key>.glb ...
  ```
- **포켓몬 모델**: 대부분 Higgsfield(Meshy)와 Hyper3D Rodin으로 만든 정적 메시입니다. 뼈대가 없어 슬라이스에서는 코드로 흔드는 방식(웹과 동일)을 씁니다. AAA 수준 애니메이션은 종족별 리깅이 필요하며 이후 단계입니다.
- **플레이어와 NPC**: 웹 버전은 코드로 조립한 치비 캐릭터라 그대로 옮길 GLB가 없습니다. 리깅된 캐릭터를 새로 만드는 것이 S4 전에 필요한 결정 사항입니다.
- **디오라마**: `assets/levels/*.diorama.glb`는 웹 게임의 실제 3D 화면을 glTF로 내보낸 것입니다(하늘, 조명, 대량 인스턴스 풀은 제외). 위치와 비율이 정확한 레퍼런스이자, 급하면 그대로 깔고 쓸 수 있는 임시 세트입니다. 셰이더 재질은 단색 재질로 바뀌어 있습니다.
- **타일 레이아웃**: `data/*.layout.json`의 `map[row][col]` 값은 각 씬 소스의 타일 열거형을 따릅니다. 소올 시티는 `CapitolCityScene.ts`의 `C` (0 ROAD, 1 SIDEWALK, 2 BUILDING, 3 TOWER, 4 WATER, 5 PARK, 6 PALACE, 7 WALL, 8 TREE, 9 PLAZA, 10 BRIDGE, 11 GRASS), 막힌 타일은 `BUILDING, TOWER, WATER, WALL`입니다. 1번 도로는 `RouteScene.ts`의 `RT` 열거형을 참고하세요.

---

## 6. 결정이 필요한 것

1. **플레이어 캐릭터**: 새 리깅 캐릭터 제작 방식(Higgsfield 3D + 리깅 서비스, Mixamo, 직접 모델링).
2. **Unreal 프로젝트 저장 방식**: 레포 밖 별도 폴더 / 별도 Git 레포 / Git LFS.
3. **렌더링 목표**: Lumen + Nanite를 쓰는 PC/Mac 고사양 지향인지, 모바일까지 고려한 가벼운 설정인지. 스킬 경험상 모바일과 웹 빌드는 Lumen/Nanite 없이 그려집니다.
4. **웹 버전과의 관계**: 웹 버전을 계속 유지하면서 Unreal 버전을 별도 제품으로 키울지, 장기적으로 교체할지.

---

## 7. 로컬에서 시작하는 법

1. Mac에서 터미널을 열고 레포로 이동합니다.
   ```bash
   cd ~/Documents/PokemonKorea
   claude
   ```
2. Claude Code에게 이렇게 요청합니다.
   > `unreal-5-9` 스킬을 사용해서 `unreal_port/PORT_PLAN.md`의 S0부터 진행해줘. Unreal 프로젝트는 `~/Documents/PokemonKorea/Unreal/PokemonString`에 만들어줘.
3. S0에서 에디터가 처음 실행될 때는 몇 분 동안 아무 반응이 없을 수 있습니다(스킬 문서 기준 첫 실행 약 3분 + 준비 약 6분). 이후 실행은 15~25초입니다.
4. 에디터를 직접 쓰는 중이라면 그 사실을 Claude Code에게 알려주세요. 스킬은 사용자가 플레이 중인 에디터를 멈추거나 재실행하지 않도록 되어 있습니다.

---

## 8. 진행 기록

| 날짜 | 단계 | 결과 |
|---|---|---|
| 2026-12-21 | S0 | `Unreal/PokemonString/PokemonString.uproject` 생성(C++ 모듈 `PokemonString`, UE 5.9, MCP·AllToolsets·Python 플러그인 켬, AndroidFileServer·Fab 끔). 에디터에서 모듈 빌드 성공(`Binaries/Mac/libUnrealEditor-PokemonString.dylib`). 로그 확인: `LogHttpListener: Created new HttpListener on 127.0.0.1:8000`, `LogModelContextProtocol: Tool search enabled: registered 4 meta-tools`. `ModelContextProtocol.GenerateClientConfig ClaudeCode`로 `.mcp.json` 생성, 레포 루트에도 복사. 남은 확인: 로컬 Claude Code에서 `python3 .claude/skills/unreal-5-9/scripts/uemcp.py info`가 PokemonString을 반환하는지. |
| 2026-12-21 | 툴킷 적용 (S1~S7 일괄) | `PokemonString_UE59_OpenWorld_FullKit` C++(플레이어·동행·NPC·포털·풀숲·배틀·HUD·게임 인스턴스)와 `Scripts/build_all_levels.py` 적용. 레벨 빌더 수정: `spawn_mesh_actor` 무한 재귀, 없는 `set_generate_overlap_events` 호출, 콘솔 `py`에서 안 되는 top-level `await`, 포켓몬센터 조명 12000 → 140. C++ 수정: 카메라 FOV(웹 세로 40° → UE 가로 65.8°), 배틀 무대가 월드 원점에 생기던 문제(루트 없는 AActor), 배틀 중 주인공이 카메라를 가리던 문제. 결과: `L_CapitolCity`(랜드마크 12, 나무 70), `L_Route1`(풀숲 22), `L_CapitolPC` 빌드 OK. 프로브: 걷기 727/750 cm(96.9%), 동행 간격 164~184 cm, 상성·데미지 16/16, 야생 배틀 승리, 회복 OK. 남은 것: Mac 패키지(BuildCookRun), 배틀이 NPC 위치와 겹침, 랜드마크·도시 디테일. |
| 2026-12-21 | 주인공 3D 모델 | 웹 게임의 `trainer_boy.png`·`trainer_girl.png`를 그대로 3D로 옮김. 원본 일러스트에서 같은 옷·얼굴의 정면 A포즈 기준 이미지를 만든 뒤 이미지→3D(30k 삼각형, PBR, 24본 리그) 생성, Idle·Walk·Run 클립을 한 스켈레톤으로 합치고 Armature 0.01 스케일을 구워 넣음(`Unreal/PokemonString/SourceArt/Hero/Hero_{boy,girl}.glb`). `Scripts/hero_pipeline.py`로 `/Game/Characters/Hero/{Boy,Girl}/…/SK_Hero*`, `A_Hero*_{Idle,Walk,Run}` 임포트, glTF 머티리얼 금속성 0. C++: `APSPlayerCharacter::SetupSkeletalHero`가 스켈레탈 메시를 쓰고 속도에 따라 Idle/Walk/Run 재생(재생 속도 = 속도/기준 속도), 없으면 기존 도형 캐릭터로 폴백. `ps.HeroGender 0/1`로 남/여 선택. PIE 확인: 키 156 cm, 남녀 모두 정상 표시·걷기. |
| 2026-12-21 | NPC 3D 모델 | 원본 그림이 있는 NPC 4명을 같은 방식으로 3D화: 송 박사(`npc_song.webp`), 곤충채집 소년(`bug_catcher_bumseok.png`), 등산가 민수(`hiker_Cheol.png`), 고궁 학자(`Scholar-Trainer Hyeonu.png`). 손에 든 소품(잠자리채·지팡이·책)은 리그용으로 뺌. Idle 클립의 엉덩이 회전(약 39°)을 GLB에서 보정. `Scripts/import_npcs.py` → `/Game/Characters/NPC/<Key>/…/SK_NPC*`, `A_NPC*_Idle`. C++: `APSNPCActor::ApplySkeletalModel`이 아키타입별 모델과 Idle 재생, 라이벌은 웹 게임처럼 주인공과 반대 성별 모델 사용, 기선·간호순·체육관 안내원은 원본 그림이 없어 기존 도형 유지. Meshy glTF는 UE에서 -X를 보고 임포트되므로 주인공·NPC 메시 yaw 180(PIE에서 확인). PIE 확인: 소올 시티(송 박사·라이벌·학자), 1번 도로(곤충채집 소년·민수) 모두 표시·Idle 재생. |
| 2026-12-21 | NPC 3D 모델 (Hyper3D) | 원본 그림이 없던 기선·간호순·체육관 안내원을 웹 게임 설정에 맞춘 기준 이미지 → Hyper3D Rodin Gen-2.5(High) → Idle 리깅으로 3D화(`SourceArt/NPC/NPC_{kisun,nurse,gymguide}.glb`, 키 1.9 단위로 정규화). `import_npcs.py`에 추가, 세 명 모두 스켈레탈 NPC로 표시. |
| 2026-12-21 | 이동 애니메이션·프로브 | `PSCharacterAnimInstance`: 엉덩이 yaw 보정을 서 있는 클립에만 적용(걷기/달리기에 걸면 몸이 옆으로 돌던 문제). 북쪽 걷기 프로브 0.66 → 0.929 통과. 동쪽 달리기 프로브 경로를 벤치·나무가 있는 광장 행(53)에서 도로 행(52)으로 옮김. `finish_cook_and_package.sh`는 C++ 소스가 dylib보다 새로우면 전체 빌드로 전환. |
| 2026-12-21 | 소올 시티 꾸미기 + 렉 줄이기 | 웹 `CityDetail3D.ts` 규칙을 그대로 옮긴 `Scripts/decorate_sool_city.py`를 `build_capitol_city`에 연결(실패해도 레벨 빌드는 계속). 바닥: 레이아웃에서 그린 4096×8192 아틀라스(`SourceArt/City/T_SoolGroundAtlas.png`, 아스팔트·노란 중앙선·흰 차선·교차로 횡단보도 104곳·보도 타일·광장 타일·잔디 얼룩과 꽃·궁궐 돌길·다리 상판)를 월드 좌표 UV 머티리얼 `M_SoolGroundAtlas`로 모든 바닥 슬래브에 적용. 소품 7종(`SM_PropLamp/Signal/Bench/Planter/Hydrant/FlowerBed/Tree`, 각 130~630 삼각형): 기존 원기둥+원뿔 나무와 공 모양 가로등을 교체하고, 연석 슬롯 규칙(교차로 신호등, 7칸마다 배너 가로등, 벤치·화분·소화전)과 광장 나무+벤치, 잔디 화단·추가 나무 약 155개 배치. 소품은 충돌 없음, 그림자는 나무·가로등·신호등·벤치만. 성능(`DefaultEngine.ini`): Lumen GI 끔, 반사 SSR, 메시 디스턴스 필드 끔, TAA, CSM 2단·2048, 그림자 거리 0.85. GI가 빠진 만큼 스카이라이트 1.22 → 1.55. Blender 미리보기로 웹 소올 시티와 같은 구성 확인. 다음: `finish_cook_and_package.sh` 재실행으로 레벨 재빌드·프로브·패키지. |
