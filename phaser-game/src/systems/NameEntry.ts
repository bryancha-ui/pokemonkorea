import { t, tr } from './i18n';

// ── Name entry (Legends: Arceus Hisui Survey Registration Scroll) ────────────
interface NameOpts {
  title: string;
  subtitle?: string;
  placeholder: string;
  defaultValue: string;
  maxLength?: number;
}

export function promptName(opts: NameOpts, onDone: (name: string) => void): void {
  const maxLength = opts.maxLength ?? 10;

  const root = document.createElement('div');
  root.style.cssText =
    'position:fixed;inset:0;z-index:30000;display:flex;align-items:center;justify-content:center;' +
    'background:rgba(10,16,28,0.84);font-family:system-ui,-apple-system,sans-serif;-webkit-tap-highlight-color:transparent;';

  const panel = document.createElement('div');
  panel.style.cssText =
    'background:linear-gradient(180deg,#f7efe0 0%,#ece0c8 100%);border:3px solid #1d2d4a;' +
    'outline:2px solid #d8ab4c;outline-offset:-8px;border-radius:16px;' +
    'padding:26px 24px;width:min(88vw,430px);box-shadow:0 14px 48px rgba(0,0,0,0.62);text-align:center;';

  const title = document.createElement('div');
  title.textContent = tr(opts.title);
  title.style.cssText = 'color:#19253a;font-weight:800;font-size:clamp(19px,5vw,24px);margin-bottom:6px;';
  panel.appendChild(title);

  if (opts.subtitle) {
    const sub = document.createElement('div');
    sub.textContent = tr(opts.subtitle);
    sub.style.cssText = 'color:#3b4963;font-size:clamp(12px,3.4vw,15px);margin-bottom:16px;line-height:1.5;';
    panel.appendChild(sub);
  }

  const input = document.createElement('input');
  input.type = 'text';
  input.value = opts.defaultValue || '';
  input.maxLength = maxLength;
  input.placeholder = tr(opts.placeholder);
  input.setAttribute('autocomplete', 'off');
  input.setAttribute('autocorrect', 'off');
  input.setAttribute('autocapitalize', 'words');
  input.setAttribute('enterkeyhint', 'done');
  input.style.cssText =
    'width:100%;box-sizing:border-box;font-size:clamp(18px,5vw,22px);font-weight:700;padding:12px 14px;border-radius:10px;' +
    'border:2px solid #263c63;background:#fbf7ee;color:#172236;text-align:center;outline:none;';
  panel.appendChild(input);

  const hint = document.createElement('div');
  hint.textContent = t(`up to ${maxLength} letters`, `${maxLength}자 이내`, `${maxLength}文字まで`);
  hint.style.cssText = 'color:#5b677d;font-size:11px;margin-top:8px;';
  panel.appendChild(hint);

  const btn = document.createElement('button');
  btn.textContent = t('OK', '확인');
  btn.style.cssText =
    'margin-top:14px;width:100%;font-size:clamp(16px,4.4vw,18px);font-weight:800;padding:12px;border-radius:10px;' +
    'border:1.5px solid #e2b653;background:#1e3254;color:#ffe89c;cursor:pointer;-webkit-tap-highlight-color:transparent;';
  panel.appendChild(btn);

  root.appendChild(panel);
  document.body.appendChild(root);

  let done = false;
  const finish = () => {
    if (done) return; done = true;
    const name = (input.value || '').trim().slice(0, maxLength) || opts.defaultValue || 'Trainer';
    root.remove();
    onDone(name);
  };
  btn.addEventListener('click', finish);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); finish(); } });

  setTimeout(() => { try { input.focus(); input.select(); } catch { /* ignore */ } }, 60);
}

/** Hisui Washi-Parchment & Survey Indigo confirmation scroll. */
export function showMessage(text: string, onDone: () => void): void {
  const root = document.createElement('div');
  root.style.cssText =
    'position:fixed;inset:0;z-index:30000;display:flex;align-items:center;justify-content:center;' +
    'background:rgba(10,16,28,0.84);font-family:system-ui,-apple-system,sans-serif;-webkit-tap-highlight-color:transparent;';
  const panel = document.createElement('div');
  panel.style.cssText =
    'background:linear-gradient(180deg,#f7efe0 0%,#ece0c8 100%);border:3px solid #1d2d4a;' +
    'outline:2px solid #d8ab4c;outline-offset:-8px;border-radius:16px;' +
    'padding:26px 24px;width:min(88vw,446px);box-shadow:0 14px 48px rgba(0,0,0,0.62);text-align:center;';
  const msg = document.createElement('div');
  msg.textContent = tr(text);
  msg.style.cssText = 'color:#1b263b;font-weight:600;font-size:clamp(15px,4vw,18px);line-height:1.58;margin-bottom:18px;';
  const btn = document.createElement('button');
  btn.textContent = t("Let's go!", '시작!', 'はじめる！');
  btn.style.cssText =
    'width:100%;font-size:clamp(16px,4.4vw,18px);font-weight:800;padding:12px;border-radius:10px;' +
    'border:1.5px solid #e2b653;background:#1e3254;color:#ffe89c;cursor:pointer;-webkit-tap-highlight-color:transparent;';
  panel.append(msg, btn);
  root.appendChild(panel);
  document.body.appendChild(root);

  let done = false;
  btn.addEventListener('click', () => { if (done) return; done = true; root.remove(); onDone(); });
}
