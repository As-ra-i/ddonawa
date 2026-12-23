// 서비스 실행에는 필요 없다. 정적 공유 이미지를 만들 때만 Playwright와 Chromium을 쓴다.
import { createRequire } from 'node:module';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { check } from '../src/api.mjs';
import { digest } from '../src/bundle.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('../dist/', import.meta.url));
const cache = fileURLToPath(new URL('../.site-cache/', import.meta.url));
const images = JSON.parse(readFileSync(join(cache, 'images.json')));
const hashesFile = join(cache, 'rendered.json');
const hashes = existsSync(hashesFile) ? JSON.parse(readFileSync(hashesFile)) : {};
const save = () => writeFileSync(hashesFile, JSON.stringify(hashes));
const template = readFileSync(new URL('../web/og.html', import.meta.url), 'utf8');
const todo = images.filter(
  (i) => i.hash !== hashes[i.path] || !existsSync(join(root, decodeURIComponent(i.path)))
);
const browser = await chromium.launch(process.argv.includes('--chrome') ? { channel: 'chrome' } : {});
let finished = 0,
  bytes = 0;
async function work() {
  const tab = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    deviceScaleFactor: 1,
    locale: 'ko-KR',
  });
  await tab.route('**/*', (r) => r.abort());
  await tab.setContent(template);
  while (todo.length) {
    const { values, hash, path } = todo.shift(),
      name = join(root, decodeURIComponent(path));
    check(
      name.startsWith(root) &&
        name.endsWith('/og.jpg') &&
        hash === digest(template + JSON.stringify(values)),
      'target'
    );
    const fits = await tab.evaluate(({ TITLE, SUB, DATE }) => {
      const title = document.querySelector('h1'),
        sub = document.querySelector('.sub');
      document.querySelector('.foot p:last-child').textContent = DATE;
      for (const [node, value, size, height] of [
        [title, TITLE, 104, 1.14],
        [sub, SUB, 36, 1.38],
      ]) {
        node.textContent = value;
        node.style.webkitLineClamp = 'none';
        node.style.fontSize = size + 'px';
        for (let s = size; s >= 20; s -= 2) {
          node.style.fontSize = s + 'px';
          if (node.offsetHeight <= 2 * s * height + s * 0.2 && node.scrollWidth <= node.offsetWidth) break;
        }
      }
      const b = (n) => n.getBoundingClientRect();
      return (
        b(title).top >= b(document.querySelector('.logo')).bottom &&
        b(sub).bottom <= b(document.querySelector('.foot')).top &&
        document.body.scrollWidth <= 1200 &&
        document.body.scrollHeight <= 630
      );
    }, values);
    check(fits, 'layout ' + path);
    const data = await tab.screenshot({ type: 'jpeg', quality: 79, timeout: 25000 });
    writeFileSync(name, data);
    hashes[path] = hash;
    finished++;
    bytes += data.length;
    if (finished % 200 === 0) {
      save();
      console.log('이번 생성', finished, '남음', todo.length, 'MB', Math.round(bytes / 1e6));
    }
  }
}
try {
  await Promise.all([work(), work()]);
} finally {
  save();
  await browser.close();
}
console.log('공유 이미지', images.length, '장 중', finished, '장 새로 생성');
