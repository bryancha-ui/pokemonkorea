// Shared, renderer-agnostic view of the line currently being spoken. DialogBox
// writes it; the 3D characters read it to move their lips, brows and hands.

export type FaceMood = 'neutral' | 'happy' | 'angry' | 'sad' | 'surprised' | 'worried' | 'determined';

export interface SpokenLine {
  open: boolean;
  typing: boolean;
  /** "Name:" prefix of the line, or '' for narration, signs and machines. */
  speaker: string;
  mood: FaceMood;
}

export const spokenLine: SpokenLine = { open: false, typing: false, speaker: '', mood: 'neutral' };

const CUES: [FaceMood, RegExp][] = [
  ['surprised', /\?!|!\?|what\?|no way|impossible|unbelievable|incredible|whoa|huh\?|뭐\?|뭐라고|설마|말도 안|세상에|헉|이럴 수가|놀라|なに|まさか|えっ/i],
  ['angry', /how dare|get out|fool|enough!|crush|destroy|grr|out of my way|감히|비켜|건방|용서|박살|없애|꺼져|방해|닥쳐|許さ|邪魔|どけ/i],
  ['sad', /sorry|miss (?:him|her|them|you)|lost (?:my|our|him|her)|alone|tears|cry|farewell|미안|슬프|슬픈|그리워|눈물|잃었|잃어버|외로|죄송|悲し|ごめん|涙/i],
  ['worried', /careful|danger|worried|afraid|scared|trouble|beware|help me|hurry|조심|위험|걱정|무서|큰일|도와|서둘|불안|危な|気をつけ|心配/i],
  ['happy', /thank|great|welcome|congrat|wonderful|haha|hehe|glad|love|well done|good (?:job|luck)|amazing|고마|감사|축하|환영|어서 ?오|좋아|하하|헤헤|후후|훌륭|멋지|대단|반가|행운|최고|ありがとう|おめでとう|ようこそ|すごい/i],
  ['determined', /battle|challenge|show me|prove|ready|strength|let'?s go|승부|도전|보여|각오|준비|증명|덤벼|가자|지키|勝負|挑戦|覚悟/i],
];

export function inferMood(text: string): FaceMood {
  for (const [mood, re] of CUES) if (re.test(text)) return mood;
  return 'neutral';
}

/** Long lines are split into pages, so a page without its own "Name:" keeps the last speaker. */
export function beginSpokenLine(text: string, firstOfConversation: boolean): void {
  const label = /^\s*([^:：\n]{1,30})[:：]\s*\S/.exec(text)?.[1].trim();
  if (label) spokenLine.speaker = label;
  else if (firstOfConversation) spokenLine.speaker = '';
  const mood = inferMood(text);
  if (label || firstOfConversation || mood !== 'neutral') spokenLine.mood = mood;
  spokenLine.open = true;
  spokenLine.typing = true;
}

export function endTyping(): void { spokenLine.typing = false; }

export function endConversation(): void {
  spokenLine.open = spokenLine.typing = false;
  spokenLine.speaker = '';
  spokenLine.mood = 'neutral';
}
