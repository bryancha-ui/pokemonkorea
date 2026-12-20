import Phaser from 'phaser';
import { t } from './i18n';
import { mobileSafeInsets } from './TouchControls';
import { BADGES } from '../data/Badges';
import {
  MAPAE,
  canEnterPyeongseong,
  hasMapae,
  isNorthStoryUnlocked,
  mapaeCount,
  PYEONGSEONG_REQUIRED_MAPAE,
  regionalMapaeCount,
} from '../data/Mapae';
import { SUMMIT_COUNTERWEIGHTS, summitWeightTrainerDefeated } from './SummitDojoPuzzle';
import {
  LANTERN_DANCE_SEQUENCE,
  LANTERN_STAGE_LANTERNS,
  lanternDanceComplete,
  lanternTrainerDefeated,
} from './LanternStagePuzzle';
import { WAVE_POOL_COURSES, waveCourseCleared } from './WavePoolGymPuzzle';
import {
  WORLD_TREE_REQUIRED_BRANCHES,
  worldTreeComplete,
  worldTreeVisitedCount,
} from './WorldTreeGymPuzzle';
import { strengthQuarryFilledCount, strengthQuarrySolved } from './StrengthQuarryPuzzle';
import { ICE_SPORT_TRIALS, iceArenaClearedCount, iceArenaComplete, iceSportCleared } from './IceArenaGymPuzzle';
import { activeStormRod, stormCliffChargedCount, stormCliffComplete } from './StormCliffGymPuzzle';

export interface QuestObjective {
  title: string;
  detail: string;
  destination: string;
  progress?: string;
}

export interface NorthernProvinceState {
  key: string;
  cityScene: string;
  subScenes: string[];
  missionDone: boolean;
  targetScene: string;
  detail: string;
  destination: string;
  subProgress?: string;
}

/** Inspect sub-stage progress for one Northern 어사대 province (`MAPAE` entry). */
export function inspectNorthernProvince(
  registry: Phaser.Data.DataManager,
  mapaeKey: string,
): NorthernProvinceState {
  switch (mapaeKey) {
    case 'kaesong': {
      const done = !!registry.get('KaesongMissionDone');
      return {
        key: 'kaesong',
        cityScene: 'KaesongCityScene',
        subScenes: [],
        missionDone: done,
        targetScene: 'KaesongCityScene',
        destination: t('Songhyeon City', '송현시티', 'ソンヒョンシティ'),
        detail: done
          ? t('Trial cleared! Challenge Chief Hyeon in Songhyeon to earn the Songhyeon Mapae.',
              '송현 시련 완료! 송현시티의 어사대장 현에게 도전해 송현 마패를 받으세요.',
              '試練達成！ソンヒョンシティのヒョンに挑み、マペを受け取ろう。')
          : t('Speak with Chief Hyeon in Songhyeon City and complete the ancient capital trial.',
              '폭포시티 고속버스(또는 북부 길)로 송현시티에 가서 어사대장 현의 시련과 시험에 도전하세요.',
              'ソンヒョンシティでヒョンに話しかけ、古都の試練に挑戦しよう。'),
      };
    }
    case 'nampo': {
      const done = !!registry.get('trainerDefeated_eosa-nampo-threat');
      return {
        key: 'nampo',
        cityScene: 'NampoCityScene',
        subScenes: ['NampoBeachScene'],
        missionDone: done,
        targetScene: done ? 'NampoCityScene' : 'NampoBeachScene',
        destination: done
          ? t('Parangpo City · Chief Haemin', '파랑포시티 · 어사대장 해민', 'パランポシティ・ヘミン')
          : t('Parangpo Beach', '파랑포 해변', 'パランポ海岸'),
        detail: done
          ? t('Rampaging Gyarados quelled! Return to Chief Haemin in Parangpo City for your Mapae exam.',
              '난동 갸라도스 진압 완료! 파랑포시티로 돌아가 어사대장 해민에게 시험을 치르고 마패를 받으세요.',
              '暴れるギャラドスを鎮めた！パランポシティのヘミンのもとへ戻り試験を受けよう。')
          : t('Take the west shore path from Parangpo to Parangpo Beach, Surf past the whirlpools and quell the Rampaging Gyarados.',
              '파랑포시티 서쪽 해안길로 파랑포 해변에 나가 소용돌이를 피해 파도타기로 난동 갸라도스를 진압하세요.',
              'パランポ西の海岸へ出て渦潮を避けながらなみのりで進み、ギャラドスを鎮めよう。'),
      };
    }
    case 'wonsan': {
      const disciples = ['wonsan-disciple-1', 'wonsan-disciple-2', 'wonsan-disciple-3'];
      const beaten = disciples.filter(k => !!registry.get(`trainerDefeated_${k}`)).length;
      const done = beaten >= disciples.length;
      const needBeach = !registry.get('trainerDefeated_wonsan-disciple-3')
        && !!registry.get('trainerDefeated_wonsan-disciple-1')
        && !!registry.get('trainerDefeated_wonsan-disciple-2');
      return {
        key: 'wonsan',
        cityScene: 'WonsanCityScene',
        subScenes: ['WonsanBeachScene'],
        missionDone: done,
        targetScene: done ? 'WonsanCityScene' : (needBeach ? 'WonsanBeachScene' : 'WonsanCityScene'),
        destination: done
          ? t('Haesol City · Chief Haegang', '해솔시티 · 어사대장 해강', 'ヘソルシティ・ヘガン')
          : needBeach
            ? t('Kalma Beach (East of Haesol)', '갈마 해변 (해솔 동쪽)', 'カルマ海岸')
            : t('Haesol City & Kalma Beach', '해솔시티 & 갈마 해변', 'ヘソルシティ＆カルマ海岸'),
        subProgress: t(`${beaten}/3 Disciples`, `제자 ${beaten}/3`, `弟子 ${beaten}/3`),
        detail: done
          ? t('All three disciples defeated! Return to Chief Haegang in Haesol City for your Mapae exam.',
              '세 제자 격파 완료! 해솔시티 중앙의 어사대장 해강에게 돌아가 마패 시험을 치르세요.',
              '三人の弟子に勝利した！ヘソルシティのヘガンのもとへ戻り試験を受けよう。')
          : needBeach
            ? t('Two disciples down! Take the east beach road in Haesol to Kalma Beach and defeat Disciple Cheon.',
                '제자 2명 격파! 해솔시티 동쪽 해변길(🏖)을 통해 갈마 해변으로 내려가 마지막 제자 천에게 승리하세요.',
                '残り一人！ヘソル東の海岸道からカルマ海岸へ行き、最後の弟子チョンに勝利しよう。')
            : t('Defeat Chief Haegang’s 3 disciples: Baekho (pier), Miru (training ground), and Cheon (east Kalma Beach).',
                '해솔시티의 제자 백호(부두)·미루(수련장)와 동쪽 갈마 해변의 제자 천까지 총 3명에게 승리하세요.',
                'ヘソルシティの弟子ベクホ・ミルと東のカルマ海岸のチョンの3人に勝利しよう。'),
      };
    }
    case 'hamhung': {
      const done = !!registry.get('trainerDefeated_eosa-hamhung-threat');
      return {
        key: 'hamhung',
        cityScene: 'HamhungCityScene',
        subScenes: ['HamhungMineScene'],
        missionDone: done,
        targetScene: done ? 'HamhungCityScene' : 'HamhungMineScene',
        destination: done
          ? t('Gangcheoldo City · Chief Cheolju', '강철도시티 · 어사대장 철주', 'カンチョルドシティ・チョルジュ')
          : t('Gangcheoldo Ore Mine', '강철도 광산', 'カンチョルド鉱山'),
        detail: done
          ? t('Berserk Steelix subdued! Return to Chief Cheolju in Gangcheoldo City for your Mapae exam.',
              '폭주 강철톤 제압 완료! 강철도시티로 돌아가 어사대장 철주에게 시험을 치르고 마패를 받으세요.',
              '暴走ハガネールを鎮めた！カンチョルドシティのチョルジュのもとへ戻り試験を受けよう。')
          : t('Take the south-east pit road in Gangcheoldo down to the Ore Mine and subdue the Berserk Steelix.',
              '강철도시티 남동쪽 갱도 길(⛏)로 내려가 강철도 광산 깊은 곳의 폭주 강철톤을 제압하세요.',
              'カンチョルド南東の坑道から鉱山へ入り、奥の暴走ハガネールを鎮めよう。'),
      };
    }
    case 'chongjin': {
      const done = !!registry.get('trainerDefeated_eosa-chongjin-threat');
      const hasKey = !!registry.get('trainerDefeated_manor-yeong') || !!registry.get('manorVaultOpen');
      return {
        key: 'chongjin',
        cityScene: 'ChongjinCityScene',
        subScenes: ['FogboundManorScene'],
        missionDone: done,
        targetScene: done ? 'ChongjinCityScene' : 'FogboundManorScene',
        destination: done
          ? t('Muyeonhang City · Chief Mukyeong', '무연항시티 · 어사대장 무경', 'ムヨンハンシティ・ムギョン')
          : t('Fogbound Manor', '안개저택', '霧の館'),
        detail: done
          ? t('Fog-Wraith Gengar banished! Return to Chief Mukyeong in Muyeonhang City for your Mapae exam.',
              '안개 팬텀 퇴치 완료! 무연항시티로 돌아가 어사대장 무경에게 시험을 치르고 마패를 받으세요.',
              '霧のゲンガーを退けた！ムヨンハンシティのムギョンのもとへ戻り試験を受けよう。')
          : hasKey
            ? t('Open the locked séance-hall door in Fogbound Manor and defeat the Fog-Wraith Gengar!',
                '안개저택 중앙 복도의 잠긴 문을 열고 깊숙한 홀의 안개 팬텀을 쓰러뜨리세요!',
                '霧の館の中央廊下の扉を開け、奥のゲンガーを倒そう！')
            : t('Enter Fogbound Manor off south-west Muyeonhang, win the vault key from Medium Yeong and defeat the Fog-Wraith Gengar.',
                '무연항 남서쪽 길(🏚)의 안개저택에 들어가 영매 영에게 열쇠를 얻고 안개 팬텀을 퇴치하세요.',
                'ムヨンハン南西の霧の館に入り、霊媒師から鍵を得てゲンガーを倒そう。'),
      };
    }
    case 'sinuiju': {
      const done = !!registry.get('trainerDefeated_eosa-sinuiju-threat');
      return {
        key: 'sinuiju',
        cityScene: 'SinuijuCityScene',
        subScenes: ['SinuijuIceCaveScene'],
        missionDone: done,
        targetScene: done ? 'SinuijuCityScene' : 'SinuijuIceCaveScene',
        destination: done
          ? t('Binghagwan City · Chief Amrok', '빙하관시티 · 어사대장 압록', 'ビンハグァンシティ・アムロク')
          : t('Binghagwan Ice Cave', '빙하관 얼음 동굴', 'ビンハグァン氷の洞窟'),
        detail: done
          ? t('Ice-Bound Beartic driven out! Return to Chief Amrok in Binghagwan City for your Mapae exam.',
              '얼음 툰베어 격퇴 완료! 빙하관시티의 어사대장 압록에게 돌아가 마패 시험을 치르세요.',
              '氷のツンベアーを退けた！ビンハグァンシティのアムロクのもとへ戻り試験を受けよう。')
          : t('Enter Binghagwan Ice Cave (south road), slide across the 5 ice stages and defeat the Ice-Bound Beartic.',
              '빙하관시티 남쪽 얼음 동굴(❄)에 들어가 5단계 빙판 퍼즐을 돌파하고 심장부의 얼음 툰베어를 물리치세요.',
              'ビンハグァン南の氷の洞窟に入り、5つの氷床ステージを抜けて奥のツンベアーを倒そう。'),
      };
    }
    case 'samjiyon': {
      const done = !!registry.get('trainerDefeated_nosdan-samjiyon-boss');
      return {
        key: 'samjiyon',
        cityScene: 'SamjiyonCityScene',
        subScenes: ['SamjiyonAjitRoadScene', 'NosdanHideoutScene'],
        missionDone: done,
        targetScene: done ? 'SamjiyonCityScene' : 'NosdanHideoutScene',
        destination: done
          ? t('Samho City · Chief Seolwon', '삼호시티 · 어사대장 설원', 'サムホシティ・ソルウォン')
          : t('Nosdan Hideout (East of Samho)', '노스단 아지트 (삼호 동쪽)', 'ノス団アジト'),
        detail: done
          ? t('Nosdan Hideout cleared! Return to Chief Seolwon in Samho City for your Mapae exam.',
              '노스단 아지트 제압 완료! 삼호시티로 돌아가 어사대장 설원에게 마패 시험을 치르세요.',
              'ノス団アジトを制압した！サムホシティのソルウォンのもとへ戻り試験を受けよう。')
          : t('Take the east mountain trail in Samho up to the Nosdan Hideout and defeat Sovereign Clemont on the top floor.',
              '삼호시티 동쪽 노스단 산책로(🥾)를 따라 노스단 아지트 최상층으로 올라가 간부 클레몬트를 격파하세요.',
              'サムホ東の山道からノス団アジト最上階へ登り、幹部クレモントを倒そう。'),
      };
    }
    default: {
      const canEnter = canEnterPyeongseong(registry);
      const regional = regionalMapaeCount(registry);
      return {
        key: 'pyeongseong',
        cityScene: 'PyeongyangCityScene',
        subScenes: ['PyeongseongCheckpointScene'],
        missionDone: canEnter,
        targetScene: canEnter ? 'PyeongyangCityScene' : 'PyeongseongCheckpointScene',
        destination: t('Gwanmunseong Capital', '관문성 (북방 수도)', 'クァンムンソン'),
        detail: canEnter
          ? t('Pass north through Gwanmunseong Checkpoint (north-east of Haesol) and defeat Supreme Commander Gwang for the final Mapae!',
              '해솔시티 북동쪽 관문성 관문을 통과해 관문성의 총사령관 광에게 승리하고 마지막 마패를 획득하세요!',
              'ヘソル北東の検問所を抜けてクァンムンソンへ入り、最高司令官クァンから最後のマペを獲得しよう！')
          : t(`Collect all ${PYEONGSEONG_REQUIRED_MAPAE} regional Mapae (${regional}/${PYEONGSEONG_REQUIRED_MAPAE}) to pass Gwanmunseong Checkpoint.`,
              `관문성 관문을 통과하려면 먼저 지방 마패 ${PYEONGSEONG_REQUIRED_MAPAE}개(현재 ${regional}/${PYEONGSEONG_REQUIRED_MAPAE})를 모아야 합니다.`,
              `検問所を通るには地方のマペ${PYEONGSEONG_REQUIRED_MAPAE}個（現在${regional}/${PYEONGSEONG_REQUIRED_MAPAE}）が必要だ。`),
      };
    }
  }
}

/** Pick the most relevant unfinished Northern province (prioritizing the player's current location or just-cleared mission). */
export function selectActiveNorthernProvince(
  registry: Phaser.Data.DataManager,
  currentScene?: string,
): NorthernProvinceState | undefined {
  const remaining = MAPAE.filter(m => !hasMapae(registry, m.key));
  if (remaining.length === 0) return undefined;

  const canEnterCapital = canEnterPyeongseong(registry);
  const states = remaining.map(m => inspectNorthernProvince(registry, m.key));
  if (currentScene) {
    const here = states.find(s =>
      (s.key !== 'pyeongseong' || canEnterCapital)
      && (s.cityScene === currentScene || s.subScenes.includes(currentScene)),
    );
    if (here) return here;
  }
  const readyForChief = states.find(s => s.key !== 'pyeongseong' && s.missionDone);
  if (readyForChief) return readyForChief;
  return states[0];
}

/**
 * Full-story objective guidance, shown as a translucent notification widget and
 * in the menu's adventure log. The active objective is derived from canonical
 * story flags, so old saves recover automatically without storing duplicate
 * quest state.
 */
export function currentQuest(registry: Phaser.Data.DataManager, currentScene?: string): QuestObjective {
  if (!registry.get('starterChosen')) {
    if (registry.get('metMomAboutSong')) return {
      title: t('Choose Your First Partner', '첫 파트너를 선택하자'),
      detail: t("Head to Prof. Song's Lab in north-east Waterfall City and choose your first Pokémon!",
        '폭포시티 북동쪽 송 박사 연구소로 가서 첫 파트너 포켓몬을 선택하세요!'),
      destination: t('Professor Song’s Lab', '폭포시티 · 송 박사 연구소'),
    };
    if (currentScene === 'PlayerRoomScene') return {
      title: t('Morning in Your 2F Room', '2층 내 방에서 아침을!'),
      detail: t('Take the stairs on the right down to 1F and talk to Mom before starting your journey.',
        '오른쪽 계단을 타고 1층 거실로 내려가 엄마와 먼저 대화하세요.'),
      destination: t('Your Home · 1F Living Room', '우리 집 · 1층 거실'),
    };
    return {
      title: t('Homecoming', '집으로 돌아가자'),
      detail: t("Swing by your home in south-west Waterfall City and talk to Mom first.",
        '폭포시티 남서쪽 우리 집에 들러 엄마와 먼저 대화하세요.'),
      destination: t('Your Home in Waterfall City', '폭포시티 · 우리 집'),
    };
  }

  if (!registry.get('rivalBattleDone')) {
    if (!registry.get('hasRunningShoes')) return {
      title: t('Pick Up Your Running Shoes', '러닝슈즈를 챙기자'),
      detail: t('Stop by your home in Waterfall City and talk to Mom to get your Running Shoes before heading out.',
        '모험을 떠나기 전에 폭포시티 우리 집에 들러 엄마에게 러닝슈즈를 받으세요.'),
      destination: t('Your Home in Waterfall City', '폭포시티 · 우리 집'),
    };
    return {
      title: t('First Steps with a Partner', '파트너와 함께하는 첫걸음'),
      detail: t('Take the south road out of Waterfall City toward Route 1 and face your Rival!',
        '폭포시티 남쪽 중앙 도로로 걸어 내려가 라이벌과 첫 배틀을 치르세요!'),
      destination: t('Waterfall City South Gate → Route 1', '폭포시티 남쪽 출구 → 1번도로'),
    };
  }

  if (registry.get('trueEndDone')) return {
    title: t('A Guardian of Two Lands', '두 지역의 수호자'),
    detail: t('The main story is complete. Explore, fill the Pokédex, breed Pokémon or challenge both Leagues again.',
      '메인 스토리를 완료했습니다. 도감을 채우고, 교배를 하거나 두 리그에 다시 도전해 보세요.'),
    destination: t('Free exploration', '자유 탐험'),
  };

  if (registry.get('partIIStarted')) {
    if (!registry.get('northReachesDone')) return {
      title: t('Win the North’s Trust', '북부의 신뢰를 얻어라'),
      detail: t('Cross the Northern Reaches and complete the border trial to open the road toward the sacred mountain.',
        '북방 변경을 건너 국경의 시련을 완수하고 성산으로 향하는 길을 여세요.'),
      destination: t('Northern Reaches', '북방 변경'),
    };
    return {
      title: t('Race to the Sacred Peak', '성스러운 봉우리로'),
      detail: t('The 어사대 trust you. Take the Northern Reaches’ north pass straight up to the Sacred Peak and protect Hwanung. (From the Onseong Mountains, the Ancient Altar also opens the hidden stair to the Sacred Peak.)',
        '어사대의 신뢰를 얻었습니다. 북방 변경 북쪽 고개를 넘어 성스러운 봉우리로 바로 올라가 환웅을 지키세요. (온성산맥 쪽에서도 고대 제단을 통해 성스러운 봉우리로 갈 수 있습니다.)'),
      destination: t('Sacred Peak', '성스러운 봉우리'),
    };
  }

  if (registry.get('northLeagueDone')) return {
    title: t('Return for the Victory Gathering', '승리의 축하연으로 돌아가자'),
    detail: registry.get('partyDayDone')
      ? t('Answer Professor Song’s urgent briefing in Capitol City to depart for the Northern Reaches — the 어사대 trial there leads straight to the Sacred Peak. From the Onseong Mountains, the Ancient Altar also opens the hidden stair to the Sacred Peak.',
        '수도시티에서 송 박사의 긴급 브리핑에 응답해 북방 변경으로 출발하세요. 그곳 어사대의 시련을 마치면 성스러운 봉우리로 바로 갑니다. 온성산맥 쪽에서도 고대 제단을 통해 성스러운 봉우리로 갈 수 있습니다.')
      : t('Fly or travel back to Capitol City! Your friends and Champion Hwangeum are waiting to celebrate your Northern League triumph.',
        '타운맵 공중날기 등으로 수도시티로 돌아가세요! 북방 리그 제패를 축하하기 위해 모두가 광장에서 기다립니다.'),
    destination: t('Capitol City', '수도시티'),
  };

  if (isNorthStoryUnlocked(registry, currentScene)) {
    if (!registry.get('flyHmGiven') && currentScene === 'CapitolCityScene') {
      return {
        title: t('Champion’s Homecoming', '챔피언의 귀환'),
        detail: t('Step into Capitol City plaza to receive HM01 Fly from Professor Song and hear your Rival’s news from the north.',
          '수도시티 광장에서 송 박사에게 비전머신 공중날기를 받고 라이벌의 북부 소식을 들으세요.'),
        destination: t('Capitol City', '수도시티'),
      };
    }

    const held = mapaeCount(registry);
    const activeProvince = selectActiveNorthernProvince(registry, currentScene);
    if (activeProvince) {
      const baseProgress = t(`${held} / ${MAPAE.length} Mapae`, `마패 ${held} / ${MAPAE.length}`, `マペ ${held} / ${MAPAE.length}`);
      return {
        title: t('The Northern Inspectorate Circuit', '북부 어사대 순례', '北部御史台巡礼'),
        detail: activeProvince.detail,
        destination: activeProvince.destination,
        progress: activeProvince.subProgress ? `${baseProgress} · ${activeProvince.subProgress}` : baseProgress,
      };
    }

    if (!registry.get('trainerDefeated_rival-5')) {
      const inPlaza = currentScene === 'NorthernPlazaScene';
      return {
        title: t('Gates of the Northern League', '북방 리그의 문턱', '北方リーグの門前'),
        detail: inPlaza
          ? t('All 8 Mapae are assembled! Approach the coliseum doors ahead and defeat your Rival to enter the Northern League!',
              '마패 8개를 모두 모았습니다! 정면의 북방 리그 콜로세움 문 앞으로 다가가 라이벌에게 승리하세요!',
              '8つのマペが揃った！正面の北方リーグ・コロシアム扉へ進み、ライバルに勝利しよう！')
          : t('All 8 Mapae are assembled! Take the north Grand Avenue out of Gwanmunseong to Northern League Forecourt and face your Rival.',
              '마패 8개를 모두 모았습니다! 관문성 북쪽 대로를 통해 북방 리그 광장으로 올라가 콜로세움 문 앞의 라이벌과 승부하세요.',
              '8つのマペが揃った！クァンムンソン北の大通りから北方リーグ広場へ向かい、ライバルと勝負しよう。'),
        destination: t('Northern League Forecourt', '북방 리그 광장', '北方リーグ広場'),
        progress: t('8 / 8 Mapae', '마패 8 / 8', 'マペ 8 / 8'),
      };
    }

    const northMasters: Array<{ key: string; nameEn: string; nameKo: string; floor: number }> = [
      { key: 'north-seorak', nameEn: 'Master Seorak', nameKo: '사천왕 설악', floor: 1 },
      { key: 'north-hanseol', nameEn: 'Master Hanseol', nameKo: '사천왕 한설', floor: 2 },
      { key: 'north-cheolgang', nameEn: 'Master Cheolgang', nameKo: '사천왕 철강', floor: 3 },
      { key: 'north-baekho', nameEn: 'Master Baekho', nameKo: '사천왕 백호', floor: 4 },
      { key: 'north-taewang', nameEn: 'Grand Champion Taewang', nameKo: '북방 챔피언 태왕', floor: 5 },
    ];
    const currentFloor = Math.max(1, Math.min(5, Number(registry.get('northLeagueFloor')) || 1));
    const nextNorth = northMasters.find(m => !registry.get(`trainerDefeated_${m.key}`)) ?? northMasters[4];
    const floorCleared = currentScene === 'NorthernColiseumScene'
      && currentFloor < 5
      && !!registry.get(`trainerDefeated_${northMasters[currentFloor - 1].key}`);
    return {
      title: t('Conquer the Northern League', '북방 리그 제패'),
      detail: floorCleared
        ? t(`Floor ${currentFloor} cleared! Climb the north stairs to ${currentFloor + 1}F.`,
            `${currentFloor}층 돌파 완료! 북쪽 계단을 올라 ${currentFloor + 1}층으로 진격하세요.`)
        : t(`Enter the Northern League Coliseum and defeat ${nextNorth.nameEn} on ${nextNorth.floor}F.`,
            `북방 리그 콜로세움 ${nextNorth.floor}층에서 ${nextNorth.nameKo}에게 승리하세요.`),
      destination: t(`Northern League · ${nextNorth.floor}F`, `북방 리그 · ${nextNorth.floor}층`),
      progress: t(`${nextNorth.floor - 1} / 5 Masters`, `북방 리그 ${nextNorth.floor - 1} / 5`),
    };
  }

  if (registry.get('sunriseGymDefeated')) {
    const southMasters: Array<{ key: string; nameEn: string; nameKo: string; floor: number }> = [
      { key: 'e4-gyeoul', nameEn: 'Elite Four Gyeoul', nameKo: '사천왕 겨울', floor: 1 },
      { key: 'e4-hwageum', nameEn: 'Elite Four Hwageum', nameKo: '사천왕 화금', floor: 2 },
      { key: 'e4-baram', nameEn: 'Elite Four Baram', nameKo: '사천왕 바람', floor: 3 },
      { key: 'e4-saleum', nameEn: 'Elite Four Saleum', nameKo: '사천왕 살음', floor: 4 },
      { key: 'champion-hwangeum', nameEn: 'Champion Hwangeum', nameKo: '챔피언 황금', floor: 5 },
    ];
    const inTower = currentScene === 'PokemonLeagueScene';
    const inPlaza = currentScene === 'LeaguePlazaScene';
    const nextSouth = southMasters.find(m => !registry.get(`trainerDefeated_${m.key}`)) ?? southMasters[4];
    const curFloor = Math.max(1, Math.min(5, Number(registry.get('hanbandoLeagueFloor')) || 1));
    const floorCleared = inTower && curFloor < 5 && !!registry.get(`trainerDefeated_${southMasters[curFloor - 1].key}`);
    if (inTower || nextSouth.floor > 1) {
      return {
        title: t('The Onnuri Pokémon League', '온누리 포켓몬리그'),
        detail: floorCleared
          ? t(`Floor ${curFloor} cleared! Climb the newly opened north stairs to ${curFloor + 1}F!`,
              `${curFloor}층 승리! 북쪽에 열린 계단을 올라 ${curFloor + 1}층으로 이동하세요!`)
          : t(`Challenge ${nextSouth.nameEn} on ${nextSouth.floor}F of the Onnuri Pokémon League!`,
              `온누리 포켓몬리그 ${nextSouth.floor}층에서 ${nextSouth.nameKo}에게 도전하세요!`),
        destination: t(`Onnuri League · ${nextSouth.floor}F`, `온누리 리그 · ${nextSouth.floor}층`),
        progress: t(`${nextSouth.floor - 1} / 5 League Halls`, `리그 전당 ${nextSouth.floor - 1} / 5`),
      };
    }
    if (inPlaza) {
      return {
        title: t('The Onnuri Pokémon League', '온누리 포켓몬리그'),
        detail: t('Enter the grand League Hall ahead to challenge the Elite Four and Champion Hwangeum!',
          '정면의 온누리 포켓몬리그 본관으로 입장해 사천왕과 챔피언 황금에게 도전하세요!'),
        destination: t('Onnuri Pokémon League Hall', '온누리 포켓몬리그 본관'),
        progress: t('8 / 8 Gym Badges', '체육관 배지 8 / 8'),
      };
    }
    return {
      title: t('The Onnuri Pokémon League', '온누리 포켓몬리그'),
      detail: !registry.get('trainerDefeated_rival-4') && currentScene === 'ScholarsRoadScene'
        ? t('Climb north up Scholars’ Road! Rest at the mid-point Pavilion, defeat your Rival near the summit and reach League Plaza.',
            '선비로 북쪽 정상으로 등반하세요! 중간 쉼터 정자에서 회복한 뒤 정상 앞 라이벌에게 승리하고 리그 광장으로 나가세요.')
        : t('Take the western Scholars’ Road from Capitol City, pass the 8-badge scanner and challenge the Pokémon League.',
            '수도시티 서쪽 성문을 통해 선비로(학자의 길)로 나가 배지 스캐너를 통과하고 온누리 포켓몬리그에 도전하세요.'),
      destination: t('Capitol City → Scholars’ Road → League', '수도시티 → 선비로 → 포켓몬리그'),
      progress: t('8 / 8 Gym Badges', '체육관 배지 8 / 8'),
    };
  }

  if (registry.get('seoraeGymDefeated') && (!registry.get('chapter9Done')
    || (!registry.get('nabiCaughtBeat') && registry.get('phase1Legendary') !== 'nabihalmang'))) return {
    title: t('Rescue the Guardian of Jeju', '제주의 수호자를 구하라'),
    detail: t('Talk to Dosik at Haean Harbor to board the ferry. On Jeju, follow the north road through the city to the volcanic vents.',
      '해안시티 부두에서 도식 어르신에게 말을 걸어 제주행 배에 타세요. 제주에 도착하면 시티 북쪽 길을 따라 한라산 분화구로 가세요.',
      'ヘアンの港でトシクさんに話しかけて乗船しよう。済州に着いたら、街から北へ進んで火口を目指そう。'),
    destination: t('Haean Harbor → Jeju Vents', '해안시티 부두 → 한라산 분화구', 'ヘアンの港 → 済州火口'),
    progress: t('7 / 8 Gym Badges', '체육관 배지 7 / 8'),
  };

  const badgeIndex = BADGES.findIndex(badge => !registry.get(badge.flag));
  if (badgeIndex >= 0) {
    const badge = BADGES[badgeIndex];
    if (badge.flag === 'gymLeaderDefeated') {
      const shadowsCleared = ['shadow-miso', 'shadow-jaemin', 'shade-yuna']
        .filter(key => registry.get(`trainerDefeated_${key}`)).length;
      const room = Math.max(1, Math.min(4, Number(registry.get('shadowGymCurrentRoom')) || 1));
      return {
        title: t('Unmask the True Shadow', '진짜 그림자를 찾아라', '真の影を見破れ'),
        detail: shadowsCleared >= 3 || room >= 4
          ? t('All shadow trials cleared! Step forward in the Sanctum and challenge Leader Jin!',
              '모든 그림자 시련 돌파! 최심부 성소에서 관장 진에게 도전해 섀도우배지를 획득하세요!',
              '影の試練を突破した！最奥でジン館長に挑もう！')
          : t(
              'Enter Capitol Gym in northern Capitol City and cross four illusion rooms. Find each real trainer to reach Leader Jin.',
              '수도시티 북쪽 수도 체육관에 입장해 네 개의 환영 방을 통과하세요. 진짜 트레이너를 찾아 관장 진에게 도달하세요.',
              'スドシティ北のシャドージムに入り、四つの幻影の間を抜けてジン館長へたどり着こう。',
            ),
        destination: t(`Capitol Shadow Gym · Trial ${room}`, `수도 체육관 · 시련 ${room}`, `スド・シャドージム · 試練 ${room}`),
        progress: t(`${shadowsCleared} / 3 Shadow Trainers`, `섀도우 트레이너 ${shadowsCleared} / 3`, `シャドウトレーナー ${shadowsCleared} / 3`),
      };
    }
    if (badge.flag === 'baekduGymDefeated') {
      const movable = SUMMIT_COUNTERWEIGHTS.filter(weight => !!weight.trainerKey);
      const aligned = movable.filter(weight => summitWeightTrainerDefeated(weight, key => registry.get(key))).length;
      const allAligned = aligned >= movable.length;
      return {
        title: t('Align the Summit Weights', '정상의 무게추를 정렬하자', '頂上の重りを整列させよう'),
        detail: allAligned
          ? t('Both counterweights are aligned! Cross the center beam and challenge Leader Byeoksan.',
              '두 무게추가 중앙에 정렬되었습니다! 발판을 건너 관장 벽산에게 도전하세요.',
              '二つの重りが整列した！足場を渡ってビョクサン館長に挑もう。')
          : t(
              'Go north from Capitol City (Route 2 → Pine Needle Town → Highland Pass) to Seolbong Summit Dojo, then defeat Taeguk and Nari.',
              '수도시티 북쪽 출구(2번도로 → 솔잎마을 → 설봉 고갯길)를 지나 설봉시티 정상 도장에서 태극과 나리에게 승리해 무게추를 정렬하세요.',
              'スド北出口からソルボンシティ頂上道場へ向かい、テグクとナリを倒して重りを整列させよう。',
            ),
        destination: t('Seolbong · Summit Dojo', '설봉시티 · 정상 도장', 'ソルボン・頂上道場'),
        progress: t(`${aligned} / ${movable.length} Weights`, `무게추 ${aligned} / ${movable.length}`, `重り ${aligned} / ${movable.length}`),
      };
    }
    if (badge.flag === 'geumgangGymDefeated') {
      const performers = LANTERN_STAGE_LANTERNS
        .filter(lantern => lanternTrainerDefeated(lantern, key => registry.get(key))).length;
      const danceDone = lanternDanceComplete(key => registry.get(key));
      return {
        title: t('Complete the Lantern Stage', '등불 무대를 완성하자', '灯籠舞台を完成させよう'),
        detail: danceDone
          ? t('The light curtain is open. Cross the stage and challenge Leader Namsun.', '빛의 장막이 열렸습니다. 무대를 건너 관장 남순에게 도전하세요.', '光の幕が開いた。舞台を渡り、ナムスン館長に挑もう。')
          : t('Head east from Seolbong through Route 3 to Geumgang Gym. Defeat the 3 performers, align their lanterns and repeat the 4 dance steps.',
              '설봉시티 동쪽 3번도로(금강 협곡)를 지나 금강 체육관에 입장하세요. 세 공연자에게 승리해 등불을 맞추고 네 걸음 춤을 완성하세요.',
              '三人の演者を倒し、灯籠の光を蓮へ重ねてから、四歩の舞を再現しよう。'),
        destination: t('Geumgang · Lantern Stage', '금강시티 · 등불 무대', 'クムガン・灯籠舞台'),
        progress: danceDone
          ? t('Final curtain raised', '마지막 장막 개방', '最後の幕が開いた')
          : registry.get('geumgangLanternsAligned')
            ? t(`Dance ${Math.min(Number(registry.get('geumgangDanceStep')) || 0, LANTERN_DANCE_SEQUENCE.length)} / ${LANTERN_DANCE_SEQUENCE.length}`, `춤 ${Math.min(Number(registry.get('geumgangDanceStep')) || 0, LANTERN_DANCE_SEQUENCE.length)} / ${LANTERN_DANCE_SEQUENCE.length}`, `舞 ${Math.min(Number(registry.get('geumgangDanceStep')) || 0, LANTERN_DANCE_SEQUENCE.length)} / ${LANTERN_DANCE_SEQUENCE.length}`)
            : t(`${performers} / 3 Performers`, `공연자 ${performers} / 3`, `演者 ${performers} / 3`),
      };
    }
    if (badge.flag === 'haeanGymDefeated') {
      const cleared = WAVE_POOL_COURSES
        .filter(course => waveCourseCleared(course, key => registry.get(key))).length;
      const trainers = ['haean-haedo', 'haean-byungchan']
        .filter(key => registry.get(`trainerDefeated_${key}`)).length;
      return {
        title: t('Ride Harang\'s Three Currents', '하랑의 세 파도를 타자', 'ハランの三つの潮流に乗ろう'),
        detail: cleared >= WAVE_POOL_COURSES.length
          ? t('All wave pools are clear. Cross the final checkpoint and challenge Leader Harang.', '모든 파도풀을 통과했습니다. 마지막 체크포인트를 건너 관장 하랑에게 도전하세요.', 'すべてのプールを突破した。最後のチェックポイントを渡り、ジムリーダー・ハランに挑もう。')
          : t('Travel north via Route 4 to Haean Wave Gym, then use LEFT and RIGHT to balance across all three surfboard currents.',
              '금강시티 북쪽 4번도로를 지나 해안 파도 체육관에 입장한 뒤, 좌우 균형을 잡아 세 파도풀 코스를 돌파하세요.',
              'レンタルボード上で左右入力を使ってバランスを取ろう。'),
        destination: t('Haean · Wave Gym', '해안시티 · 파도 체육관', 'ヘアン・波ジム'),
        progress: t(`${cleared} / 3 Wave Pools · ${trainers} / 2 Trainers`, `파도풀 ${cleared} / 3 · 트레이너 ${trainers} / 2`, `プール ${cleared} / 3・トレーナー ${trainers} / 2`),
      };
    }
    if (badge.flag === 'forestGymDefeated') {
      const visited = worldTreeVisitedCount(key => registry.get(key));
      const trainers = ['forest-chungha', 'forest-minho']
        .filter(key => registry.get(`trainerDefeated_${key}`)).length;
      const complete = worldTreeComplete(key => registry.get(key));
      return {
        title: t('Climb Every Bough of the World Tree', '세계수의 모든 가지를 오르자', '世界樹のすべての枝を登ろう'),
        detail: complete && trainers === 2
          ? t('The summit vines are open. Jump from a crown branch to Leader Noksaek.', '정상 덩굴이 열렸습니다. 수관 가지에서 뛰어 관장 녹색에게 도전하세요.', '頂上のツタが開いた。樹冠の枝から跳び、ジムリーダー・ノクセクに挑もう。')
          : t('Follow Route 5 into Forest City World Tree Gym. Select connected branches with LEFT/RIGHT and jump with SPACE / A.',
              '해안시티에서 5번도로를 지나 수림시티 세계수 체육관에 입장하세요. 좌우로 가지를 고르고 SPACE/A로 모든 가지를 방문하세요.',
              '左右でつながった枝を選び、SPACE / Aでジャンプしよう。'),
        destination: t('Forest · World Tree Canopy', '수림시티 · 세계수 체육관', '森・世界樹の樹冠'),
        progress: t(
          `${visited} / ${WORLD_TREE_REQUIRED_BRANCHES.length} Branches · ${trainers} / 2 Trainers`,
          `가지 ${visited} / ${WORLD_TREE_REQUIRED_BRANCHES.length} · 트레이너 ${trainers} / 2`,
          `枝 ${visited} / ${WORLD_TREE_REQUIRED_BRANCHES.length}・トレーナー ${trainers} / 2`,
        ),
      };
    }
    if (badge.flag === 'dolmoeGymDefeated' && !registry.get('dolmoeRuinsDone')) {
      const diggersBeaten = ['ruins-nosdan-1', 'ruins-nosdan-2']
        .filter(k => !!registry.get(`trainerDefeated_${k}`)).length;
      const guardianWoke = !!registry.get('dolmoeGuardianWoke');
      return {
        title: t('Protect the Dolmen Ruins', '고인돌 유적을 지켜라'),
        detail: guardianWoke
          ? t('Daejangseung has awakened at the broken west dolmen! Calm or catch the ancient guardian so Leader Sandol can return to the Gym.',
              '서쪽 봉인 고인돌에서 수호신 대장승이 깨어났습니다! 대장승과 맞서 진정시키거나 포획해 유적을 안정시키세요.')
          : t('Travel via Route 6 to Dolmoe City and enter Dolmen Ruins to the west. Drive off both Team Nos diggers alongside Leader Sandol.',
              '수림시티에서 6번도로를 거쳐 돌뫼시티 서쪽 고인돌 유적으로 가세요. 관장 산돌을 도와 노스단 발굴단 2명을 물리치세요.'),
        destination: t('Dolmoe Dolmen Ruins', '돌뫼 고인돌 유적'),
        progress: guardianWoke
          ? t('Calm Daejangseung', '대장승 진정시키기')
          : t(`${diggersBeaten} / 2 Diggers`, `노스단 발굴단 ${diggersBeaten} / 2`),
      };
    }
    if (badge.flag === 'dolmoeGymDefeated' && !registry.get('chapter7Done')) return {
      title: t('Professor Song’s Urgent Call', '송 박사의 긴급 호출'),
      detail: t('Heal your team, then enter Professor Song’s lab in north-east Capitol City to hear what Team Suri and Team Nos are planning.',
        '팀을 회복한 뒤 수도시티 북동쪽 송 박사 연구소에 들어가 수리단과 노스단의 움직임을 확인하세요.'),
      destination: t('Capitol City · Professor Song’s Lab', '수도시티 · 송 박사 연구소'),
      progress: t('5 / 8 Gym Badges', '체육관 배지 5 / 8'),
    };
    if (badge.flag === 'dolmoeGymDefeated') {
      const filled = strengthQuarryFilledCount(key => registry.get(key));
      const trainers = ['dolmoe-bawoo', 'dolmoe-doran']
        .filter(key => registry.get(`trainerDefeated_${key}`)).length;
      const solved = strengthQuarrySolved(key => registry.get(key));
      return {
        title: t('Build the Rune Boulder Bridge', '문양 바위 다리를 완성하자', '紋章岩の橋を完成させよう'),
        detail: solved && trainers === 2
          ? t('The fissure is bridged. Cross to the north dais and challenge Leader Sandol.', '균열 위에 다리가 완성됐습니다. 북쪽 단상으로 건너가 관장 산돌에게 도전하세요.', '裂け目に橋が完成した。北の壇上へ渡り、ジムリーダー・サンドルに挑もう。')
          : t('Push the circle, triangle and square boulders one tile at a time into their matching holes, and defeat both stoneworkers.', '원형·삼각형·사각형 바위를 한 칸씩 밀어 같은 문양의 홈에 넣고 두 석공에게 모두 승리하세요.', '円・三角・四角の岩を1マスずつ押して同じ紋章の穴へ入れ、二人の石工に勝利しよう。'),
        destination: t('Dolmoe · Strength Quarry Gym', '돌뫼시티 · 괴력 채석장 체육관', 'トルメ・怪力採石場ジム'),
        progress: t(
          `${filled} / 3 Rune Boulders · ${trainers} / 2 Trainers`,
          `문양 바위 ${filled} / 3 · 트레이너 ${trainers} / 2`,
          `紋章岩 ${filled} / 3・トレーナー ${trainers} / 2`,
        ),
      };
    }
    if (badge.flag === 'seoraeGymDefeated') {
      const events = iceArenaClearedCount(key => registry.get(key));
      const coaches = ['seorae-nunsong', 'seorae-baram']
        .filter(key => registry.get(`trainerDefeated_${key}`)).length;
      const complete = iceArenaComplete(key => registry.get(key));
      const nextEvent = ICE_SPORT_TRIALS.find(trial => !iceSportCleared(trial, key => registry.get(key)));
      return {
        title: t('Master the Three Ice Sports', '세 가지 빙상 종목을 마스터하자', '三つの氷上競技を極めよう'),
        detail: complete && coaches === 2
          ? t('All result boards are lit. Cross the final gate and challenge Leader Yeona.', '모든 기록판에 불이 들어왔습니다. 마지막 관문을 지나 관장 연아에게 도전하세요.', 'すべてのリザルトボードが点灯した。最後のゲートを越え、ジムリーダー・ヨナに挑もう。')
          : t('Travel through Dolmoe Mine and Seorae Pass to Seorae Ice Arena, then clear short track, speed skating and figure skating.',
              '돌뫼 광산과 서래 고개를 지나 서래 빙상 경기장에 입장한 뒤, 쇼트트랙·스피드스케이팅·피겨스케이팅과 코치전을 순서대로 돌파하세요.',
              'ショートトラック、スピードスケート、フィギュアを順番に完走し、各リンクコーチに勝利しよう。'),
        destination: nextEvent
          ? t(`Seorae Ice Arena · Event ${nextEvent.index + 1}`, `서래 빙상 경기장 · ${nextEvent.index + 1}종목`, `ソレ氷上競技場・第${nextEvent.index + 1}種目`)
          : t('Seorae Ice Arena · Final Gate', '서래 빙상 경기장 · 마지막 관문', 'ソレ氷上競技場・最終ゲート'),
        progress: t(
          `${events} / 3 Events · ${coaches} / 2 Coaches`,
          `종목 ${events} / 3 · 코치 ${coaches} / 2`,
          `種目 ${events} / 3・コーチ ${coaches} / 2`,
        ),
      };
    }
    if (badge.flag === 'sunriseGymDefeated') {
      const rods = stormCliffChargedCount(key => registry.get(key));
      const engineers = ['sunrise-seongwoo', 'sunrise-daehwi']
        .filter(key => registry.get(`trainerDefeated_${key}`)).length;
      const activeRod = activeStormRod(key => registry.get(key));
      const liftReady = stormCliffComplete(key => registry.get(key)) && engineers === 2;
      return {
        title: t('Chain the Lightning to the Summit', '낙뢰를 정상까지 연쇄 전달하자', '落雷を頂まで連鎖させよう'),
        detail: liftReady
          ? t('All rods are charged. Ride the lightning elevator and challenge Leader Beonge.', '모든 피뢰침이 충전됐습니다. 번개 승강기를 타고 관장 번개에게 도전하세요.', 'すべての避雷針が充電された。雷エレベーターでジムリーダー・ポンゲに挑もう。')
          : t('Head east from Seorae Town into Sunrise City Gym. Match each lightning rod’s direction & height, then shelter on the insulated pad.',
              '서래마을 동쪽 길로 해돋이시티 체육관에 입장하세요. 각 피뢰침의 방향과 높이를 맞춘 뒤 낙뢰 순간 절연 발판으로 대피하세요.',
              '各避雷針の方向と高さを受電器に合わせ、落雷時は絶縁パッドへ避難しよう。'),
        destination: activeRod
          ? t(`Stormwatcher Cliffs · Rod ${activeRod.index + 1}`, `폭풍관측 절벽 · ${activeRod.index + 1}번 피뢰침`, `嵐見の断崖・避雷針${activeRod.index + 1}`)
          : t('Stormwatcher Cliffs · Upper Circuit', '폭풍관측 절벽 · 상층 회로', '嵐見の断崖・上層回路'),
        progress: t(
          `${rods} / 3 Rods · ${engineers} / 2 Engineers`,
          `피뢰침 ${rods} / 3 · 기술자 ${engineers} / 2`,
          `避雷針 ${rods} / 3・技師 ${engineers} / 2`,
        ),
      };
    }
    return {
      title: t(`Earn the ${badge.name}`, `${badge.city} 체육관에 도전하자`, `${badge.city}ジムのバッジを獲得しよう`),
      detail: t(`Travel to ${badge.city} and defeat ${badge.leader}.`, `${badge.city}로 가서 ${badge.leader}에게 승리하세요.`,
        `${badge.city}へ向かい、${badge.leader}に勝利しよう。`),
      destination: t(`${badge.city} Gym`, `${badge.city} 체육관`, `${badge.city}ジム`),
      progress: t(`${badgeIndex} / ${BADGES.length} Gym Badges`, `체육관 배지 ${badgeIndex} / ${BADGES.length}`, `ジムバッジ ${badgeIndex} / ${BADGES.length}`),
    };
  }

  return {
    title: t('Explore Onnuri', '온누리를 탐험하자'),
    detail: t('Open the Town Map and continue toward the next unvisited city.', '타운맵을 열고 아직 방문하지 않은 다음 도시로 향하세요.'),
    destination: t('Town Map', '타운맵'),
  };
}

export function currentQuestHint(registry: Phaser.Data.DataManager, currentScene?: string): string {
  const quest = currentQuest(registry, currentScene);
  return `${quest.title} · ${quest.destination}${quest.progress ? `  ${quest.progress}` : ''}`;
}

/** Completed headline milestones for the menu quest log. */
export function completedQuestMilestones(registry: Phaser.Data.DataManager): string[] {
  const result: string[] = [];
  if (registry.get('starterChosen')) result.push(t('Received a first partner Pokémon', '첫 파트너 포켓몬을 받음'));
  if (registry.get('rivalBattleDone')) result.push(t('Won the first rival battle', '첫 라이벌 배틀에서 승리'));
  const badges = BADGES.filter(badge => !!registry.get(badge.flag)).length;
  if (badges) result.push(t(`Earned ${badges} of 8 Gym Badges`, `체육관 배지 ${badges}/8 획득`, `ジムバッジ ${badges}/8 獲得`));
  if (registry.get('chapter9Done')) result.push(t('Protected Nabihalmang at Jeju', '제주에서 나비할망을 지킴'));
  if (registry.get('championDefeated')) result.push(t('Became the Onnuri Champion', '온누리 챔피언 등극'));
  const mapae = mapaeCount(registry);
  if (mapae) result.push(t(`Earned ${mapae} of 8 Northern Mapae`, `북부 마패 ${mapae}/8 획득`, `北部マペ ${mapae}/8 獲得`));
  if (registry.get('northLeagueDone')) result.push(t('Conquered the Northern League', '북방 리그 제패'));
  if (registry.get('trueEndDone')) result.push(t('Protected Hwanung and completed the journey', '환웅을 지키고 여정을 완수함'));
  return result;
}

/**
 * Mount the top-left quest guide widget onto a scene — call once in create(). It
 * is screen-fixed and renders nothing when there is no active objective. Re-derived
 * on every scene create, so returning to a scene always shows the current step.
 */
export function mountQuestHint(scene: Phaser.Scene): Phaser.GameObjects.Container | undefined {
  const hint = currentQuestHint(scene.registry, scene.scene.key);

  const padX = 13, padY = 9, badgeR = 12, gap = 10, wrap = 312;
  const textX = padX + badgeR * 2 + gap;

  const label = scene.add.text(0, 0, hint, {
    fontSize: '13px', color: '#f4f9ff', fontStyle: 'bold',
    stroke: '#040a16', strokeThickness: 2,
    wordWrap: { width: wrap }, lineSpacing: 3,
  }).setOrigin(0, 0);

  const boxW = textX + Math.min(wrap, Math.ceil(label.width)) + padX;
  const boxH = Math.max(badgeR * 2 + padY * 2, Math.ceil(label.height) + padY * 2);
  label.setPosition(textX, (boxH - label.height) / 2);

  // Pokémon Violet dark-indigo glass objective capsule with warm gold trim.
  const radius = Math.min(14, Math.round(boxH / 2));
  const panel = scene.add.graphics();
  panel.fillStyle(0x020612, 0.38); panel.fillRoundedRect(3, 5, boxW, boxH, radius);
  panel.fillStyle(0x091328, 0.86); panel.fillRoundedRect(0, 0, boxW, boxH, radius);
  panel.fillStyle(0xffffff, 0.05); panel.fillRoundedRect(2, 2, boxW - 4, Math.round(boxH * 0.44), Math.max(4, radius - 2));
  panel.lineStyle(1.6, 0xf4c84b, 0.88); panel.strokeRoundedRect(0, 0, boxW, boxH, radius);

  // Golden Scarlet/Violet objective emblem.
  const cx = padX + badgeR, cy = boxH / 2;
  const badge = scene.add.graphics();
  badge.fillStyle(0xf7c948, 1); badge.fillCircle(cx, cy, badgeR);
  badge.lineStyle(1.5, 0xfff3c4, 0.9); badge.strokeCircle(cx, cy, badgeR);
  const bang = scene.add.text(cx, cy, '✦', {
    fontSize: '14px', color: '#1b1400', fontStyle: 'bold',
  }).setOrigin(0.5);

  const widget = scene.add.container(0, 0, [panel, badge, bang, label]);
  widget.setScrollFactor(0).setDepth(400);
  // Compensate for camera zoom around (W/2, H/2) so scrollFactor(0) widgets never
  // project off the top-left of the canvas on zoomed overworld/mobile cameras.
  const place = () => {
    const W = scene.scale.width;
    const H = scene.scale.height;
    const safe = mobileSafeInsets(W, H);
    const zoom = scene.cameras?.main?.zoom || 1;
    const s = 1 / zoom;
    const sx = safe.left + 14;
    const sy = safe.top + 14;
    widget.setScale(s);
    widget.setPosition(W * 0.5 * (1 - s) + sx * s, H * 0.5 * (1 - s) + sy * s);
  };
  place();
  scene.scale.on('resize', place);
  window.addEventListener('pokemonkorea:mobile-layout', place);
  scene.events.once('shutdown', () => {
    scene.scale.off('resize', place);
    window.removeEventListener('pokemonkorea:mobile-layout', place);
  });
  return widget;
}
