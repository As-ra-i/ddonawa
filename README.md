# 또나와

영업시간을 한 시간 앞당긴 날, AI가 손님에게 예전 마감 시간을 알려 주면 어떨까요? **또나와는 점주가 가게 정보를 다시 확인할 서비스를 찾고, 교대할 때 남은 일만 다음 근무자에게 건네는 점검표예요.**

[또나와 열기](https://as-ra-i.github.io/ddonawa/) · [49초 시연 영상](https://youtu.be/zYjlrESsKaY) · [두 곳이 남은 점검표 체험](https://as-ra-i.github.io/ddonawa/#q=places-cafes--seoul-gangnam&name=%EC%96%B4%ED%8D%BC%EC%95%A4%EC%96%B8%EB%8D%94&week=2026-12-20&item=0&check=35) · [질문 125개 둘러보기](https://as-ra-i.github.io/ddonawa/questions/)

| 이번 주에 달라진 곳 | 점주가 두 곳을 확인한 뒤 | 다음 근무자가 받은 링크 |
| --- | --- | --- |
| <img src="docs/start-390-light.png" width="250" alt="서울 강남 카페, 언급 수는 같고 서비스 한 곳이 교체된 화면"> | <img src="docs/owner.png" width="250" alt="네 곳 중 두 곳을 확인해 남은 두 곳만 복사하는 화면"> | <img src="docs/handoff.png" width="250" alt="구글 AI 개요와 네이버 AI 브리핑만 남은 점검표"> |

화면 속 가게의 언급 기록은 [GenRank.com의 강남 카페 질문](https://www.genrank.com/ko-kr/q/places-cafes--seoul-gangnam)에서 가져왔어요. 영업시간 변경과 확인 표시는 사용법을 보여 주는 예시예요. [어두운 화면](docs/start-390-dark.png)과 [컴퓨터 화면](docs/start-1366-light.png)도 볼 수 있어요.

## 네 곳에서 네 곳으로, 무엇이 바뀌었을까요?

2026년 12월 13일과 20일 시작 주에 [어퍼앤언더](https://as-ra-i.github.io/ddonawa/b/places-cafes--seoul-gangnam/%EC%96%B4%ED%8D%BC%EC%95%A4%EC%96%B8%EB%8D%94/)를 언급한 서비스는 각각 네 개였어요. Gemini, 구글 AI 개요, 네이버 AI 브리핑에는 계속 나왔어요. **Claude에서 빠지고 ChatGPT에서 새로 나왔어요.** 지난주 점검표를 그대로 쓰면 이번 주에 확인할 곳 하나를 놓쳐요.

두 주 모두 여섯 서비스의 이름 목록이 있었던 질문 105개를 살펴봤어요. 두 주 연속 등장하고 언급 수가 같았던 질문과 이름의 조합은 1,165건이었어요. 그중 **252건, 약 22%**에서 서비스 구성이 바뀌었어요. 같은 질문에서 같은 표기는 한 번만 세요. 표본 안의 변화예요. [계산 기준과 한계](docs/method.md)를 함께 봐 주세요.

## 교대 전 1분

1. **가게를 골라요.** 업종과 지역을 고르고 이름을 입력하거나 목록에서 눌러요. 한 글자 다른 후보는 같은 곳이 맞을 때만 합쳐요. 이름이 없으면 원래 질문을 복사해 직접 확인할 수 있어요.
2. **바꾼 정보를 기록해요.** 날짜와 항목을 고르면 가장 최근 주에 가게를 언급한 서비스가 나와요. 새로 등장한 곳부터 확인해요.
3. **가게 공지와 대조해요.** 확인 질문을 복사해 직접 묻거나, 검색형 서비스에서는 제시된 검색어를 써요. 각 답을 보고 “맞아요”, “달라요”, “정보 없음”을 고르세요. 가게의 실제 정보를 판정하는 사람은 점주예요.
4. **남은 일만 건네요.** “맞아요”를 제외한 점검표를 복사해서 전달해요. 받은 사람은 링크를 열고 남은 항목을 확인한 뒤 결과를 복사해 답장할 수 있어요. 서로의 기록은 자동으로 바뀌지 않아요.
5. **다음 주에 다시 봐요.** “내 가게로 저장”으로 보관하거나 “캘린더에 담기”로 받은 일정을 달력에 추가하세요. 변경한 주를 제외하고 바로 앞뒤 주의 기록이 모이면 같은 서비스끼리 비교할 수 있어요.

검색과 기록에 로그인이 필요 없어요. 변경일과 서비스별 확인 내역은 해당 브라우저의 로컬 저장소에 남아요. 브라우저 데이터를 지우면 사라질 수 있어요. 인계 링크에는 질문, 가게 표기, 항목, 측정 주와 남은 서비스가 담겨요. 복사한 문장에는 남은 곳의 확인 상태도 포함돼요. 전달하기 전에 내용을 살펴보세요. 이전 주 링크는 오래된 점검표로 표시해요.

## 실행과 검사

Node.js 22.14 이상이면 기본 실행에 다른 패키지나 API 키가 필요 없어요. 저장소 맨 위의 `index.html`은 데이터가 들어 있는 단일 파일이고 `web/index.html`은 빌드용 틀이에요. 파일로 열면 자료 확인은 생략하고 다른 질문의 상세 링크는 공개 사이트로 열려요.

```sh
npm run build
npm run verify
npm test
npm start
```

마지막 명령이 출력하는 로컬 주소에서 앱과 질문별 문서를 볼 수 있어요. 테스트 중 수집 당시의 비공개 대조 파일이 필요한 세 가지는 공개 소스에서 건너뛰어요. 공개 데이터 자체를 다시 세는 검사는 그대로 실행돼요.

### 정적 사이트와 화면 검사

```sh
npm install --no-save --package-lock=false playwright@1.58.2 axe-core@4.10.3
npx playwright install chromium webkit
npm run site
npm run images
npm run check:site
npm run test:browser
npm run test:browser -- --webkit
npm start -- --dist
```

이미 설치된 Chrome은 `npm run images -- --chrome`과 `npm run test:browser -- --chrome`으로 선택할 수 있어요. 이미지를 만들 때 한글 글꼴이 필요해요. 화면 검사는 320부터 1440픽셀까지 아홉 너비, 두 색상 모드, 저장, 인계, 링크 만료, 지연·오류·재시도, 파일 저장과 스크립트를 끈 화면을 다뤄요. 브라우저 엔진에서 검사했어요. 실제 휴대폰과 보조 기기 사용 환경에 따라 다를 수 있어요.

`main`에 소스를 두고 GitHub Pages는 `gh-pages`의 루트에서 `dist/` 안의 파일만 제공해요. 초기 화면, 전체 질문, 지역, 업종, 질문, 질문별 이름에 각각 정적 주소와 개별 제목, 설명, 공유 그림, 원문 링크가 있어요. 배포할 때는 이전 판 파일이 섞이지 않은 출력 폴더에서 `npm run check:site`를 통과한 결과만 사용해요.

## 사용한 GenRank.com API

- `GET https://www.genrank.com/api/v2/runs?language=ko&scope=regional&weeks=8`에서 측정 완료된 한국어 지역 질문의 주를 찾아요.
- `GET https://www.genrank.com/api/v2/questions/{slug}/results?language=ko&week=YYYY-MM-DD`에서 질문별 일요일 시작 주의 응답을 받아요. 예를 들어 `places-cafes--seoul-gangnam`이 강남 카페예요.

브라우저는 API 키를 받지 않아요. 운영자가 관리하는 수집 코드만 표준 입력으로 키를 받아 인증해요. 키를 명령행 인수나 파일에 적지 마세요. 다음은 대화형 Bash 또는 Zsh에서 주간 자료를 확인하는 방법이에요.

```sh
(read -r -s GENRANK_INPUT && printf '%s' "$GENRANK_INPUT") | npm run latest
```

- 새 주가 있으면 위 예시의 `npm run latest`를 `npm run refresh`로 바꿔 실행해요. 기존 주를 재사용하고 새 주의 자료만 받아요. 한 주 추가 시 캐시가 비어 있으면 확인 1회와 질문 125회가 필요해요. 네 주를 처음부터 대조하는 `npm run reproduce`는 별도 명령이고 미리 할당량을 확인해야 해요.
- 자료는 `data/cache/`에 보관해 중단 후 재사용해요. 호출 제한, 인증 오류, 오래된 응답이나 불완전한 판을 만나면 중단해요. 모든 질문이 확인돼야 `data/pack.json`과 `data/plan.json`을 교체해요. 수집 직후에는 아직 웹에 게시되지 않아요.
- 운영자가 빌드, 테스트, 사이트 검사 후 새 판을 배포해요. 웹앱은 열 때와 “최신 자료 확인”을 누를 때 같은 사이트의 `edition.json`을 읽어요. 느리거나 실패하면 마지막으로 배포한 기록을 계속 보여 주고 재시도를 안내해요.

## 제작

참가자가 대상과 용도, 공개 범위를 정하고 출품을 결정했어요. Claude와 OpenAI Codex로 기획을 구체화하고 화면, 코드를 만들고 자료와 동작을 검증했어요. 영상은 실제 앱을 Playwright로 조작해 캡처하고, AI로 만든 한국어 내레이션과 음악을 FFmpeg로 편집했어요. 서비스별 언급 기록과 통계는 GenRank.com API 자료에서 계산해요.
