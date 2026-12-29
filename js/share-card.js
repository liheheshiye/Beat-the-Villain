/**
 * Draw a shareable result card and hand it to Web Share / download.
 */
import { t, getLang } from './i18n.js';
import { myInviteCode, inviteLink } from './invite.js';

export function drawResultCard(stats) {
  const W = 720;
  const H = 960;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');

  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#2a1218');
  bg.addColorStop(0.55, '#150e17');
  bg.addColorStop(1, '#0b070c');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);

  g.strokeStyle = 'rgba(231,184,90,0.55)';
  g.lineWidth = 6;
  g.strokeRect(28, 28, W - 56, H - 56);

  g.fillStyle = '#c9352c';
  g.beginPath();
  g.arc(W - 120, 140, 70, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#fff3df';
  g.font = '900 36px "Songti SC","Noto Serif SC",serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const seal = String(t('result.seal') || 'OK').replace(/\n/g, ' ');
  g.fillText(seal.slice(0, 4), W - 120, 140);

  g.fillStyle = '#f6ecd8';
  g.font = '900 54px "Songti SC","Noto Serif SC",serif';
  g.textAlign = 'center';
  g.fillText(t('app.title'), W / 2, 220);

  g.fillStyle = '#e7b85a';
  g.font = '700 34px "Songti SC","Noto Serif SC",serif';
  g.fillText(t('result.title'), W / 2, 300);

  g.fillStyle = 'rgba(246,236,220,0.85)';
  g.font = '20px system-ui,sans-serif';
  wrapText(g, t('result.sub'), W / 2, 360, W - 120, 32);

  g.fillStyle = '#f6ecd8';
  g.font = '600 24px system-ui,sans-serif';
  g.fillText(t('result.stats', {
    hits: stats && stats.hits != null ? stats.hits : 0,
    throws: stats && stats.throws != null ? stats.throws : 0
  }), W / 2, 460);

  const when = new Date();
  g.fillStyle = 'rgba(194,173,157,0.9)';
  g.font = '18px system-ui,sans-serif';
  g.fillText(when.toLocaleDateString(getLang()), W / 2, 510);

  g.fillStyle = '#e7b85a';
  g.font = '700 22px system-ui,sans-serif';
  g.fillText(t('share.inviteLabel') + ' ' + myInviteCode(), W / 2, 600);

  g.fillStyle = 'rgba(246,236,220,0.7)';
  g.font = '16px system-ui,sans-serif';
  wrapText(g, inviteLink(), W / 2, 650, W - 100, 24);

  g.fillStyle = 'rgba(194,173,157,0.75)';
  g.font = '16px system-ui,sans-serif';
  g.fillText(t('app.disclaimer'), W / 2, H - 70);

  return c;
}

function wrapText(g, text, x, y, maxW, lineH) {
  const words = String(text || '').split(/\s+/);
  let line = '';
  let yy = y;
  for (let i = 0; i < words.length; i++) {
    const test = line ? line + ' ' + words[i] : words[i];
    if (g.measureText(test).width > maxW && line) {
      g.fillText(line, x, yy);
      line = words[i];
      yy += lineH;
    } else line = test;
  }
  if (line) g.fillText(line, x, yy);
}

export async function shareResultCard(stats) {
  const canvas = drawResultCard(stats);
  const blob = await new Promise(function (resolve) {
    canvas.toBlob(function (b) { resolve(b); }, 'image/png');
  });
  if (!blob) return { ok: false, code: 'BLOB' };
  const file = new File([blob], 'beat-the-villain.png', { type: 'image/png' });
  const link = inviteLink();
  if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
    try {
      await navigator.share({
        title: t('app.title'),
        text: t('share.text', { code: myInviteCode() }),
        url: link,
        files: [file]
      });
      return { ok: true, mode: 'share' };
    } catch (e) {
      if (e && e.name === 'AbortError') return { ok: false, code: 'CANCELLED' };
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'beat-the-villain.png';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(link);
  } catch (e) { /* ignore */ }
  return { ok: true, mode: 'download' };
}
