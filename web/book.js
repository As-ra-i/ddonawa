// 오직 사용자가 저장을 선택한 가게와 변경 날짜, 확인 상태만 로컬에 둔다.
// 임의 검색어, 실제 주소·영업시간, 입력한 가게 이름 원문은 기록하지 않는다.
const Book = (() => {
  const storageKey = 'ddonawa.book.v2';
  const choices = ['미확인', '맞아요', '달라요', '정보 없음'];
  const blank = () => ({ pins: [], notes: [] });
  const id = (r) => [r.slug, ...r.keys].join('/');
  const noteId = (r) => [id(r), r.date, r.kind].join('/');
  const choice = (q, used) => ({ slug: q.slug, keys: used.map((g) => g.key), label: used[0]?.label || '' });
  const get = (q, p) => p.keys.map((k) => Again.groups(q).find((g) => g.key === k)).filter(Boolean);
  function parse(value, questions) {
    if (!value) return blank();
    if (value.length > 2000000) throw Error('size');
    const book = JSON.parse(value);
    const ref = (r) =>
      questions.some((q) => q.slug === r.slug) &&
      typeof r.label === 'string' &&
      r.label.length <= 180 &&
      Array.isArray(r.keys) &&
      r.keys.length > 0 &&
      r.keys.length <= 9 &&
      r.keys[0] === Again.key(r.label) &&
      r.keys.every((k) => typeof k === 'string' && /^[가-힣a-z0-9]{1,200}$/.test(k));
    const snapshot = (s, d) =>
      s === null ||
      (s?.date === d &&
        typeof s.version === 'string' &&
        Array.isArray(s.cells) &&
        s.cells.every(
          (c) => Array.isArray(c) && typeof c[0] === 'string' && ['hit', 'miss', 'none'].includes(c[1])
        ));
    const note = (r) =>
      ref(r) &&
      Week.valid(r.date) &&
      Week.kinds.includes(r.kind) &&
      snapshot(r.before, Week.bounds(r.date).before) &&
      snapshot(r.after, Week.bounds(r.date).after) &&
      Array.isArray(r.checks) &&
      r.checks.every(
        (a) => Array.isArray(a) && Week.valid(a[0]) && typeof a[1] === 'string' && choices.includes(a[2])
      );
    if (
      !Array.isArray(book.pins) ||
      !Array.isArray(book.notes) ||
      !book.pins.every(ref) ||
      !book.notes.every(note)
    )
      throw Error('invalid');
    return book;
  }
  function fold(book, d, questions) {
    for (let i = 0; i < book.notes.length; i++) {
      const n = book.notes[i],
        q = questions.find((x) => x.slug === n.slug);
      if (!q) continue;
      const names = get(q, n).flatMap((g) => g.names);
      book.notes[i] = Week.update(n, d, Again.board(q, names));
    }
    return book;
  }
  function read(questions, d) {
    try {
      const original = localStorage.getItem(storageKey);
      const result = fold(parse(original, questions), d, questions);
      if (original && JSON.stringify(result) !== original)
        localStorage.setItem(storageKey, JSON.stringify(result));
      return { book: result, error: '' };
    } catch (e) {
      return {
        book: blank(),
        error:
          e.name === 'SecurityError'
            ? '이 브라우저에서 저장이 차단됐어요.'
            : '기존 기록을 읽지 못해 그대로 보관했어요.',
      };
    }
  }
  function save(change, questions, d) {
    const next = fold(parse(localStorage.getItem(storageKey), questions), d, questions);
    change(next);
    const value = JSON.stringify(next);
    parse(value, questions);
    localStorage.setItem(storageKey, value);
    return next;
  }
  function checks(note, date) {
    return new Map(note.checks.filter((item) => item[0] === date).map(([, m, result]) => [m, result]));
  }
  function marked(note, date, m, status) {
    if (!choices.includes(status)) throw Error('status');
    note.checks = note.checks.filter(([w, name]) => !(w === date && name === m));
    if (status !== choices[0]) note.checks.push([date, m, status]);
  }
  return { storageKey, choices, id, noteId, choice, get, parse, fold, read, save, checks, marked };
})();
