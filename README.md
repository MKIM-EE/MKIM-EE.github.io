# MKIM-EE.github.io

개인 홈페이지의 소스 저장소. GitHub Pages로 배포되며 주소는 https://mkim-ee.github.io/ 이다.
연구 소개, 논문 목록, 특허와 등록 프로그램, CV를 정적 HTML로 제공한다.

![GitHub Pages](https://img.shields.io/badge/GitHub-Pages-222222?style=flat-square)
![Python](https://img.shields.io/badge/build-Python%203.12%20(stdlib%20only)-3776AB?style=flat-square)

## Overview

| 항목 | 내용 |
|---|---|
| 방식 | `data/*.json`에 내용을 두고, 빌드 스크립트가 HTML을 미리 생성한다. 별도 프레임워크나 패키지 설치가 없다. |
| 페이지 | About, Research, Publications, IP, News, CV |
| 글꼴 | Pretendard (subset, OFL 라이선스 파일 포함) |
| 자동 갱신 | GitHub Actions가 하루 두 번 Google Scholar 지표를 가져와 변경이 있으면 commit한다. |

## How It Works

```mermaid
flowchart LR
    A["data/*.json<br/>내용 수정"] --> B["scripts/build.py<br/>HTML 생성"]
    B --> C["index.html 등<br/>미리 렌더링된 페이지"]
    D["scripts/fetch_scholar.py<br/>Scholar 지표"] --> E["data/scholar.json"]
    E --> B
    C --> F["GitHub Pages 배포"]
```

## Editing the Site

내용을 바꿀 때는 HTML을 직접 고치지 않고 `data/` 아래 JSON을 고친 뒤 빌드한다.

```bash
python scripts/build.py
```

저장소 루트에서 실행하면 `index.html`, `research/`, `publications/`, `ip/`, `news/`, `404.html`, `sitemap.xml`이 다시 만들어진다.
`journals/`와 `conferences/`는 `publications/`로, `patents/`는 `ip/`로 보내는 리다이렉트 페이지다. `cv/index.html`은 본문 일부만 생성하고, 나머지 스타일과 스크립트는 직접 작성한 것이다.
빌드 후 생성된 HTML을 함께 commit한다.

| 파일 | 내용 |
|---|---|
| `data/profile.json` | 프로필(이름, 소속, 연구 관심사, 링크) |
| `data/research.json` | 연구 내용(현재, 이전) |
| `data/journals.json`, `data/conferences.json` | 논문 목록(저널 SCI/KCI, 학회 국제/국내) |
| `data/projects.json` | 수행 과제(국가·공공 `national`, 기업 `industry`, 인력양성 `training`). 공개 저장소이므로 연구비, 참여율, 연구책임자는 적지 않는다 |
| `data/patents.json` | 특허(등록 `registration`, 출원 `application`)와 등록 프로그램(`software`: 개발자 `authors`, 저작권자 `holder`) |
| `data/scholar.json` | Google Scholar 지표(자동 갱신) |

### News 탭

News는 따로 관리하지 않는다. 수상(`data/profile.json`의 `awards`), 특허와 프로그램, 저널 논문, 참석한 학회(`academic_activities`)에서 자동으로 만들어진다. 학회는 논문 수와 상관없이 한 줄이며, 학회 논문은 Publications에만 나온다.

- 증서 그림: 그림을 `assets/images/news/`에 넣고 해당 항목에 `"image": "assets/images/news/파일명.webp"`를 추가한다. 특허와 프로그램은 `data/patents.json`, 상장은 `data/profile.json`의 `awards`이다.
- 수상: `awards`에 날짜, 상 이름, 행사, 수상자(`recipient`), 논문, 그림을 적는다. 수상자는 기록용이며 화면에는 나오지 않는다.
- 특허증의 등록사항 쪽에는 발명자의 주소와 생년월일이 있으므로 올리지 않는다. 프로그램 등록증은 아래쪽 2차원 바코드를 잘라내고 올린다.

### 논문 첫 쪽 그림

SCI 논문은 `data/journals.json`에 `"image"`와 `"license"`를 함께 넣으면 첫 쪽 그림이 나온다. 둘 중 `license`가 없으면 빌드가 멈춘다. 오픈액세스 논문은 `CC BY 4.0` 또는 `CC BY-NC-ND 4.0`, 그 외에는 `© 2025 IEEE` 같은 저작권 표시를 쓴다. 전문 PDF는 올리지 않는다.

증서와 첫 쪽 그림은 Publications, IP, News에 함께 나오고, 누르면 같은 화면에서 크게 보인다. 상장은 `data/profile.json`의 `"paper"`가 학회 논문 제목과 같으면 그 논문 옆에도 나온다.

### CV

CV는 KR과 EN 두 버전이고 실적은 같다. 틀은 모두 영어이며, KR은 국내 실적만 한국어로 보여 준다. `data/*.json`의 `title_en`이 EN 버전 제목이며, `title_en_source`는 공식 영문 제목(`official`)인지 직접 번역한 것(`translated`)인지 적어 두는 기록이며 화면에는 나오지 않는다. 한국어 논문, 특허, 과제를 추가할 때 두 항목을 함께 적는다. 기관의 영문명은 `scripts/build.py`의 `AGENCY_EN`에 있다.

### 홈 배너

`js/hero.js`가 학습된 작은 신경망(3-16-16-4)과 변압기 코어의 FEM 결과를 그린다. 데이터는 `assets/figures/hero.bin`, `hero.json`이며, 코어 6개를 미리 풀어 둔 것이다. 브라우저는 삼각형을 그리고 두 해를 섞기만 한다(초당 30장). GPU가 없거나 느리면 정지 그림 `hero.webp`, `hero-phone.webp`로 바뀐다. 치수와 데이터는 일반 교과서 모델에서 만든 것으로, 과제 자료가 아니다.

### Research 탭

`data/research.json`의 `figure`는 그림 종류(`space`, `flux`, `focus`, `solar`), `papers`는 연결할 논문 제목의 일부이다. 일치하는 논문이 없으면 빌드가 멈춘다.

## Automatic Scholar Update

`.github/workflows/scholar.yml`이 매일 06:17과 18:17(KST)에 실행된다. Actions 탭에서 수동으로 실행할 수도 있다.

1. `scripts/fetch_scholar.py`로 공개 Scholar 프로필에서 지표를 가져온다. 실패하면(접근 차단 등) 기존 값을 그대로 둔다.
2. `scripts/build.py`로 HTML을 다시 만든다.
3. 파일이 바뀐 경우에만 commit하고 push한다.

## Repository Layout

```
index.html, research/, publications/, ip/, news/, cv/   생성된 페이지
journals/, conferences/, patents/                    publications와 ip로 가는 리다이렉트
data/                                                 사이트 내용 (JSON)
scripts/                                              build.py, fetch_scholar.py
assets/                                               글꼴, 이미지, 아이콘, 그림 데이터(figures)
styles.css, js/                                       스타일, 공통 스크립트, 움직이는 그림(scene, hero, flux, field, focus)
.github/workflows/scholar.yml                         Scholar 자동 갱신
```

## License

글꼴(Pretendard)은 `assets/fonts/Pretendard-OFL-LICENSE.txt`의 OFL 라이선스를 따른다.
