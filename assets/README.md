# assets

앱 밖에서 쓰는 브랜드 파일. 앱이 실제로 불러 쓰는 아이콘은 `src/app/icon.svg`·`public/` 에 따로 있다.

## logo

나리 얼굴은 앱 아이콘(`src/app/icon.svg`)과 같은 좌표에서 잘라 왔다. 글자는 Pretendard Bold 를 윤곽선으로 바꿔 넣어서 글꼴이 없는 곳에서도 똑같이 보인다.

| 파일 | 모양 |
| --- | --- |
| `nari-icon.svg` | 앱 아이콘 그대로(둥근 사각 배경 포함) |
| `nari-mark.svg` | 나리만, 배경 없음 |
| `nanal-ko-vertical.svg` · `nanal-en-vertical.svg` | 나리 아래에 이름(나날 · Nanal) |
| `nanal-ko-horizontal.svg` · `nanal-en-horizontal.svg` | 나리 오른쪽에 이름 |

- `-dark` 가 붙은 파일은 어두운 바탕용이다. 지평선과 글자만 밝은 색(`#faf6f1`)으로 바뀌고 나리 색은 그대로다
- `png/` 에 SVG 마다 긴 변 512px·1024px 투명 PNG 가 있다 (`nari-icon` 은 둥근 모서리 밖만 투명)
- 이름 글자는 지평선 아래 끝에 맞춘다. 나리 둘레에 지평선 두께(22) 정도의 여백을 두었으니 더 붙여 쓰지 않는다

다시 만들기: `pip install fonttools brotli` 후 `python3 scripts/logo/build.py && NODE_PATH=$(npm root -g) node scripts/logo/png.mjs`
