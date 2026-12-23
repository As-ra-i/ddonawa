import { preview } from '../src/server.mjs';
import { build } from '../src/bundle.mjs';

try {
  const server = preview(build(), { useDist: process.argv.includes('--dist') });
  server.on('error', () => {
    console.error('로컬 미리보기를 열 수 없어요. index.html을 브라우저에서 열어 주세요.');
    process.exitCode = 1;
  });
  server.listen(0, '127.0.0.1', () => {
    console.log('http://127.0.0.1:' + server.address().port + '/');
  });
  for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => server.close());
} catch {
  console.error('파일을 만들지 못했어요. npm test로 자료를 확인해 주세요.');
  process.exitCode = 1;
}
