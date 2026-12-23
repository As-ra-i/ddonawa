// 처음부터 대조할 때만 전체를 요청한다. 주간 변경분은 npm run refresh로 받는다.
process.argv[2] = '--reproduce';
await import('./refresh.mjs');
