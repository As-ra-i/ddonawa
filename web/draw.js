// 공유 이미지: 최근 두 주를 나란히 놓고 달라진 곳을 말로도 적는다. app.js 뒤에서 불러야 이 draw 가 쓰인다
function draw({ label, n, rows, used }) {
  const W = 1080,
    H = 1350,
    L = 80,
    R = W - L,
    ink = '#1d1d1f',
    gray = '#5e5e63',
    line = '#d2d2d7',
    blue = '#0066cc';
  const c = el('canvas', { width: W, height: H }),
    g = c.getContext('2d');
  const font = (w, s) =>
    (g.font = `${w} ${s}px -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`);
  const cut = (t, max) => {
    if (g.measureText(t).width <= max) return t;
    const s = [...t];
    while (s.length && g.measureText(s.join('') + '…').width > max) s.pop();
    return s.join('').trimEnd() + '…';
  };
  const text = (t, x, y, color, max = R - L, align = 'left') => {
    g.textAlign = align;
    g.fillStyle = color;
    g.fillText(cut(t, max), x, y);
  };
  // 낱말 단위로 줄을 나누고, 한 낱말이 너무 길면 글자에서 나눈다
  const wrap = (t, max) => {
    const out = [];
    let now = '';
    for (const word of t.split(/\s+/)) {
      if (now && g.measureText(`${now} ${word}`).width > max) out.push(now), (now = '');
      now = now ? `${now} ${word}` : word;
      while (g.measureText(now).width > max) {
        const s = [...now];
        let k = s.length;
        while (k > 1 && g.measureText(s.slice(0, k).join('')).width > max) k--;
        out.push(s.slice(0, k).join(''));
        now = s.slice(k).join('');
      }
    }
    return now ? [...out, now] : out;
  };
  const rule = (y, color = line, w = 2) => {
    g.fillStyle = color;
    g.fillRect(L, y, R - L, w);
  };
  const disc = (x, y, r) => {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fillStyle = blue;
    g.fill();
  };
  const node = (x, y, cell) => {
    if (cell === 'none') return font(600, 36), text('?', x, y + 13, gray, 60, 'center');
    g.lineCap = g.lineJoin = 'round';
    g.beginPath();
    if (cell === 'hit') {
      disc(x, y, 27);
      g.beginPath();
      g.moveTo(x - 11, y + 1);
      g.lineTo(x - 3, y + 9);
      g.lineTo(x + 12, y - 9);
      g.strokeStyle = '#fff';
      g.lineWidth = 5.5;
    } else {
      g.arc(x, y, 19, 0, Math.PI * 2);
      g.strokeStyle = '#86868b';
      g.lineWidth = 4;
    }
    g.stroke();
  };

  g.fillStyle = '#fff';
  g.fillRect(0, 0, W, H);

  // 이름과 질문
  g.fillStyle = blue;
  g.fillRect(L + 15, 84, 40, 9);
  disc(L + 16, 88, 16);
  disc(L + 58, 88, 16);
  font(700, 36);
  text('또나와', L + 90, 101, ink);
  font(500, 32);
  text(short(S.q), R, 100, gray, 560, 'right');

  font(700, 46);
  text(label, L, 208, ink);
  font(500, 30);
  text(`“${S.q.q}”${used.length > 1 ? `, 표기 ${used.length}개를 합쳤어요` : ''}`, L, 256, gray);

  // 이번 주의 변화 한 문장. 세 줄을 넘지 않게 줄인다
  const d = Week.diff(rows),
    say = Week.summary(d);
  let size = 76,
    lines;
  do {
    font(700, size);
    // 쉼표 앞뒤가 각각 한 줄에 들어가면 거기서 나눈다
    const half = say.split(/(?<=,) /);
    lines =
      half.length === 2 && half.every((t) => g.measureText(t).width <= R - L) ? half : wrap(say, R - L);
  } while (lines.length > (size > 58 ? 2 : 3) && (size -= 4) > 40);
  const lh = Math.round(size * 1.2);
  let y = 296 + lh;
  lines.slice(0, 3).forEach((t, i) => text(i === 2 && lines.length > 3 ? `${t}…` : t, L, y + i * lh, ink));
  y += (Math.min(lines.length, 3) - 1) * lh;

  // 두 주 비교표
  const xa = 500,
    xb = 670,
    top = y + 84,
    foot = 1074,
    dy = Math.min(92, (foot - top - 24) / (rows.length + 1));
  const [a, b] = D.dates.slice(-2);
  font(600, 28);
  text(`${weekName(a)} 주`, xa, top, gray, 160, 'center');
  text(`${weekName(b)} 주`, xb, top, ink, 160, 'center');
  rows.forEach(({ m, cells }, i) => {
    const [p, q] = cells.slice(-2),
      t = top + 24 + i * dy,
      mid = t + dy / 2;
    const [word, strong] =
      p === 'none' || q === 'none'
        ? ['비교 불가']
        : p === 'hit'
        ? q === 'hit'
          ? ['계속 나옴']
          : ['빠짐', 1]
        : q === 'hit'
        ? ['새로 나옴', 1]
        : ['두 주 모두 없음'];
    rule(t);
    font(600, 32);
    text(AI[m] || m, L, mid + 11, ink, 330);
    if (p === 'hit' && q === 'hit') {
      g.fillStyle = blue;
      g.fillRect(xa, mid - 7, xb - xa, 14);
    }
    node(xa, mid, p);
    node(xb, mid, q);
    font(strong ? 700 : 500, 32);
    text(word, R, mid + 11, strong ? ink : gray, 230, 'right');
  });
  const t = top + 24 + rows.length * dy,
    mid = t + dy / 2;
  rule(t, ink, 3);
  font(700, 32);
  // 셀 수 없는 답은 0개로 적지 않는다
  const some = d.compared > 0;
  text(
    !some
      ? '비교할 수 없어요'
      : d.compared < rows.length
      ? `비교 가능한 ${d.compared}개 중`
      : `서비스 ${d.compared}개 중`,
    L,
    mid + 11,
    ink,
    360
  );
  text(some ? `${d.before}개` : '?', xa, mid + 11, ink, 160, 'center');
  text(some ? `${d.after}개` : '?', xb, mid + 11, ink, 160, 'center');

  // 4주 합계와 읽을 때 조심할 점
  font(600, 30);
  const skipped = rows.length * D.dates.length - n.asked;
  text(
    n.asked
      ? `4주 동안 답 ${n.asked}개 중 ${n.hits}개에 나왔어요.${
          skipped ? ` 셀 수 없는 답 ${skipped}개는 뺐어요.` : ''
        }`
      : '4주 동안 이름을 셀 수 있는 답이 없었어요.',
    L,
    1130,
    ink
  );
  font(400, 27);
  text('AI마다 한 주에 한 번 받은 답이라 다시 물으면 다를 수 있어요.', L, 1174, gray);
  text('자주 나왔다고 더 좋은 곳이라는 뜻은 아니에요.', L, 1212, gray);
  rule(1244);
  font(500, 26);
  text(PUBLIC.replace(/^https?:\/\/|\/$/g, ''), L, 1294, ink, 310);
  text(`출처 GenRank.com, ${period}`, R, 1294, gray, 600, 'right');
  return c;
}
