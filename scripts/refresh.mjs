// 운영자 전용. 키는 표준 입력으로만 읽고, 응답 본문이나 요청 오류 원문은 콘솔에 남기지 않는다.
import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from 'node:fs';
import { refresh } from '../src/refresh.mjs';
import { check } from '../src/api.mjs';
import { pack } from '../src/analysis.mjs';
const at = (name) => new URL('../data/' + name, import.meta.url);
const load = (f) => JSON.parse(readFileSync(f));
const store = (target, obj) => {
  const tmp = new URL(target.href + '.part');
  writeFileSync(tmp, JSON.stringify(obj), { mode: 0o600 });
  renameSync(tmp, target);
};
const mode = process.argv[2] ?? '--check';
async function main() {
  check(['--check', '--apply', '--reproduce'].includes(mode), 'mode');
  const token = readFileSync(0, 'utf8').trim(),
    d = pack(),
    plan = load(at('plan.json'));
  const cache = (s, w) => at('cache/' + s + '/' + w + '.json');
  const result = await refresh({
    d,
    plan,
    token,
    aliases: load(at('aliases.json')),
    onlyCheck: mode === '--check',
    full: mode === '--reproduce',
    read(slug, w, q) {
      const file = cache(slug, w);
      if (!existsSync(file)) return null;
      const old = load(file);
      check(old.q === q && old.slug === slug, 'cache');
      return old.week;
    },
    write(slug, w, q, week) {
      mkdirSync(at('cache/' + slug + '/'), { recursive: true, mode: 0o700 });
      store(cache(slug, w), { slug, q, week });
    },
  });
  console.log(
    '한국 지역 측정 완료 주',
    result.latest,
    '새 주',
    result.fresh.length,
    '질문 요청',
    result.used
  );
  if (mode === '--reproduce') {
    const { isDeepStrictEqual } = await import('node:util');
    check(isDeepStrictEqual(result.data, d), 'different');
    for (const { slug, q, weeks } of result.questions) {
      mkdirSync(at('weeks/'), { recursive: true, mode: 0o700 });
      store(at('weeks/' + slug + '.json'), { slug, q, weeks });
    }
    console.log('저장 자료와 일치해요.');
    return;
  }
  if (!result.data) return;
  // 모든 질문과 날짜를 확인한 다음에만 교체한다. 실패하면 직전 판을 유지한다.
  store(at('cache/previous-pack.json'), d);
  store(at('cache/previous-plan.json'), plan);
  try {
    store(at('pack.json'), result.data);
    store(at('plan.json'), result.plan);
  } catch (e) {
    store(at('pack.json'), d);
    store(at('plan.json'), plan);
    throw e;
  }
  console.log('자료를 갱신했어요. npm run build와 npm test로 확인하세요. 아직 게시하지 않았어요.');
}
main().catch((e) => {
  const reason =
    /^(?:http_\d{3}|format|stale|quota|pending|different|panel|incomplete|date|plan|runs|cache|question|scope|edition|slot|mode|position)$/.test(
      e.message
    )
      ? e.message
      : 'network_or_data';
  console.error('자료 확인 중단', reason, '이전 공개본은 그대로예요.');
  process.exitCode = 1;
});
