---
title: "웹뷰를 열 때마다 토큰을 다시 발급받던 이유"
date: 2026-12-22
description: "웹뷰마다 분리된 JS 메모리 때문에 화면을 열 때마다 Access Token을 재발급하던 문제를, Refresh Token은 HttpOnly 쿠키에 두고 Access Token만 앱 메모리로 공유해 해결했습니다."
heroImage: "/assets/img/webview-token-auth/webview-token-thumbnail.png"
heroAlt: "수정 전에는 세 웹뷰가 각각 토큰을 재발급하고, 수정 후에는 하나의 Access Token을 공유하는 일러스트"
categories: ["Native"]
tags: ["React Native", "Expo", "WebView", "인증", "JWT", "성능 최적화"]
draft: false
---

응답 시간을 보던 중, API 서버 앞단의 릴레이 로그에서 이상한 패턴을 발견했습니다.

직전 요청은 정상인데 `POST /auth/reissue`가 계속 호출됐습니다. 한 기기에서는 **20초 동안 세 번**이나 토큰을 재발급했습니다.

결론부터 말하면 토큰 만료가 원인이 아니었습니다.

> **새 웹뷰의 JS 메모리가 비어 있었기 때문입니다.**  
> 쿠키는 웹뷰끼리 공유됐지만, 메모리의 Access Token은 공유되지 않았습니다.

24시간 로그에서 확인한 값은 다음과 같습니다.

| 확인한 항목 | 결과 |
| --- | ---: |
| 재발급 뒤 1분 안에 다시 재발급 | **63.9%** |
| 직전 10초 동안 다른 API의 401이 없었던 재발급 | **99.6%** |
| 재발급 시작부터 다음 API 완료까지 | **중앙값 790ms, P95 1,413ms** |

상품 목록 API 자체는 200ms 남짓이었습니다. 하지만 앞에 재발급이 붙으면서 화면이 열리는 데 1초를 넘기곤 했습니다.

> 릴레이 로그는 요청을 IP와 User-Agent 조합으로 묶었습니다. 같은 기기라고 확정할 수는 없습니다.  
> 수정 뒤 결과도 시뮬레이터와 목 API에서 먼저 확인했습니다. 실제 사용자 수치는 앱 업데이트 뒤 다시 측정해야 합니다.

## 증상: 화면을 열 때마다 재발급했다

한 기기의 로그를 시간순으로 놓으면 이랬습니다.

| 시각 | 요청 | 소요 |
| --- | --- | ---: |
| 16:38:00.071 | **POST /auth/reissue** | 217ms |
| 16:38:00.459 | GET /boards | 224ms |
| 16:38:09.031 | GET /home | 232ms |
| 16:38:16.391 | **POST /auth/reissue** | 206ms |
| 16:38:16.802 | GET /boards/{id}/products | 207ms |
| 16:38:20.762 | **POST /auth/reissue** | 185ms |

재발급 약 0.4초 뒤에는 항상 화면에 필요한 API가 이어졌습니다.

즉, **화면을 열 때마다 재발급이 한 번씩 붙고 있었습니다.**

이 앱은 화면 내용은 웹이 그리고, 화면 이동은 네이티브 스택이 맡습니다. 한 웹뷰 안에서 경로만 바꾸는 대신 화면을 열 때마다 웹뷰를 하나씩 쌓습니다.

[하이브리드 앱의 화면 이동은 어떻게 설계할까?](/posts/hybrid-app-native-webview-navigation/)

토큰은 이렇게 보관하고 있었습니다.

| | Access Token | Refresh Token |
| --- | --- | --- |
| 수명 | 1시간 | 14일 |
| 용도 | 일반 API의 `Authorization` 헤더 | 재발급과 로그아웃 |
| 저장 위치 | 웹뷰의 JS 메모리 | HttpOnly 쿠키 |

Refresh Token이 담긴 쿠키 저장소는 웹뷰들이 함께 사용합니다. 반면 JS 메모리는 웹뷰마다 새로 생깁니다.

```text
웹뷰 1: Access Token 있음
  ↓ 새 화면 열기
웹뷰 2: Access Token 없음 → POST /auth/reissue
  ↓ 새 화면 열기
웹뷰 3: Access Token 없음 → POST /auth/reissue
```

새 웹뷰는 Access Token이 없는 채로 시작했습니다. 로그인 확인 로직은 이를 세션 없음으로 판단했고, 쿠키를 이용해 토큰을 다시 발급했습니다.

**같은 웹과 같은 쿠키를 사용해도, 웹뷰의 JS 메모리까지 공유되지는 않습니다.**

## 지연보다 더 위험했던 Refresh Token 회전

불필요한 요청과 0.8초 안팎의 지연만 문제라면 미리 재발급해 숨길 수도 있습니다.

하지만 서버는 재발급할 때마다 **Refresh Token도 새것으로 교체**하고 있었습니다. 이를 Refresh Token Rotation이라고 합니다.

두 웹뷰가 거의 동시에 재발급하면 이런 일이 생길 수 있습니다.

1. 첫 요청이 Refresh Token을 새것으로 교체합니다.
2. 두 번째 요청은 이미 폐기된 Refresh Token을 보냅니다.
3. 두 번째 요청은 401을 받고, 사용자는 로그아웃됩니다.

24시간 동안 재발급 실패가 24건 있었습니다. 모두 이 경쟁 때문이라고 확인한 것은 아니지만, 재발급이 많을수록 요청이 겹칠 기회도 늘어납니다.

웹뷰 하나 안에서는 진행 중인 재발급 Promise를 공유해 중복을 막을 수 있습니다. 그러나 웹뷰 1의 변수는 웹뷰 2에서 보이지 않습니다.

**웹 코드만으로는 앱 전체의 중복 재발급을 막을 수 없었습니다.**

## 토큰을 어디에 둘지 다시 정했다

해결에 앞서 저장 위치부터 정리했습니다.

### Refresh Token은 HttpOnly 쿠키

Refresh Token은 수명이 길고 새 Access Token을 계속 만들 수 있습니다. JavaScript가 읽을 수 없는 **HttpOnly 쿠키**에 그대로 두었습니다.

쿠키에는 `Secure`, `SameSite=Lax`, 인증 API로 한정한 `Path`를 적용했습니다.

```http
Set-Cookie: refresh=...; HttpOnly; Secure; SameSite=Lax;
  Path=/api/v1/auth; Max-Age=1209600
```

HttpOnly 쿠키는 JavaScript에서 꺼낼 수 없지만, `credentials: 'include'`를 켠 `fetch` 요청에는 실려 갑니다. 웹은 인증 API를 부를 때만 이 옵션을 켭니다. [MDN의 Set-Cookie 설명](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie)

`Path=/api/v1/auth` 덕분에 상품 목록 같은 일반 요청에는 Refresh Token이 붙지 않습니다.

### Access Token은 메모리

Access Token은 `localStorage`가 아니라 **JS 메모리**에 뒀습니다.

`localStorage`의 값은 같은 오리진의 JavaScript가 언제든 읽을 수 있습니다.

OWASP도 세션 식별자 같은 민감 정보를 넣지 말라고 권고합니다. [OWASP HTML5 Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html)

메모리의 토큰은 새로고침이나 앱 재시작 때 사라집니다. 그래도 Refresh Token 쿠키가 남아 있으므로 한 번 재발급하면 세션을 복구할 수 있습니다.

따라서 필요한 것은 영구 저장소가 아니었습니다.

**앱이 실행되는 동안만 살아 있는 공용 메모리**면 충분했습니다.

## 해결: 앱은 Access Token만 잠깐 맡는다

정석은 앱이 Refresh Token까지 Keychain에 들고 재발급도 직접 하는 방식입니다. 하지만 지금은 로그인을 웹이 하고, Refresh Token도 웹뷰 쿠키로 받고 있습니다. 이걸 옮기면 백엔드와 맞춘 쿠키 세션 구조를 다시 짜야 합니다.

모자란 건 Access Token을 나눠 쓰는 것 하나였습니다. 그래서 그만큼만 고쳤습니다.

> **Refresh Token과 재발급은 웹에 그대로 두고, 앱은 Access Token만 잠깐 맡는다.**

![수정 전에는 새 웹뷰마다 토큰을 재발급한다. 수정 후에는 앱 메모리가 Access Token만 잠시 맡아 새 웹뷰에 전달하고, Refresh Token은 HttpOnly 쿠키에 남는다.](/assets/img/webview-token-auth/webview-token-flow.excalidraw.svg)

흐름은 세 단계입니다.

1. 웹뷰는 재발급 전에 앱 메모리에서 Access Token을 찾습니다.
2. 유효한 토큰이 없을 때만 쿠키로 재발급합니다.
3. 새로 발급한 Access Token을 앱 메모리에 다시 맡깁니다.

### 앱 메모리에 토큰을 맡기고 꺼낸다

앱 구현은 단순합니다. 모듈 변수 하나에 Access Token을 보관하고, 웹뷰 브릿지에 `restore`, `adopt`, `logout` 세 동작을 노출했습니다.

```ts
let sharedAccessToken: string | null = null;

export const nativeAuth = {
  async restore() {
    return {
      handoffCode: sharedAccessToken && encode(sharedAccessToken),
    };
  },

  async adopt({ handoffCode }) {
    const token = decode(handoffCode);
    if (token !== undefined) sharedAccessToken = token;
  },

  async logout() {
    sharedAccessToken = null;
  },
};
```

`restore`는 새 웹뷰가 사용할 토큰을 돌려줍니다. `adopt`는 로그인이나 재발급으로 얻은 토큰을 앱에 맡깁니다.

두 메서드는 브릿지에 원래 있던 자리였습니다. 웹과 앱이 세션을 주고받으려고 만들어 두고 비워 둔 상태였습니다. `handoffCode`도 그때 정한 필드 이름이라, 그 안에 `{ accessToken }`을 JSON으로 담아 주고받습니다.

로그아웃할 때는 웹의 토큰과 쿠키뿐 아니라 앱 메모리도 함께 비웁니다. 기기 저장소에는 쓰지 않으므로 앱 프로세스가 끝나면 토큰도 사라집니다.

### 웹은 앱을 먼저 확인하고, 없을 때만 재발급한다

기존에는 Access Token이 없으면 바로 `/auth/reissue`를 호출했습니다. 수정 뒤에는 앱 메모리를 먼저 확인합니다.

```ts
async function renew() {
  const shared = await loadShared(accessToken);

  if (shared) {
    accessToken = shared;
    return true;
  }

  const token = await reissueWithCookie();
  accessToken = token;
  share?.save(token);
  return true;
}
```

`share`는 웹 쪽에서 `restore`·`adopt` 브릿지를 감싼 객체입니다. 일반 브라우저에서는 브릿지가 없으므로 `null`이고, 그때는 예전처럼 바로 재발급합니다.

앱에서 유효한 토큰을 받으면 네트워크 요청 없이 끝납니다. 토큰을 받지 못했을 때만 기존 방식대로 HttpOnly 쿠키를 사용해 재발급합니다.

재발급에 성공하면 새 Access Token을 앱에 다시 맡깁니다. 이후에 열리는 웹뷰는 같은 토큰을 받아 사용할 수 있습니다.

### 앱에서 받은 토큰도 한 번 거른다

앱이 준 값을 그대로 쓰지는 않았습니다. `loadShared`에서 세 가지를 확인합니다.

```ts
const SHARE_TIMEOUT_MS = 1_000;

async function loadShared(rejected: string | null) {
  if (!share) return null;
  try {
    const token = await withTimeout(share.load(), SHARE_TIMEOUT_MS);
    return token && token !== rejected && !expiresSoon(token) ? token : null;
  } catch {
    return null;
  }
}
```

- **방금 401을 받은 토큰이면 버립니다.** 앱이 거절된 토큰을 그대로 돌려주면 같은 401이 반복됩니다.
- **만료까지 30초 미만이면 버립니다.** 받자마자 첫 API가 401로 한 바퀴 도는 일을 피합니다.
- **앱이 1초 안에 답하지 않으면 기다리지 않습니다.** 브릿지가 멈춰도 화면은 예전처럼 재발급으로 열립니다.

앱 쪽에도 조건이 하나 있습니다. **지금 보이는 자사 페이지의 요청에만 토큰을 건넵니다.** 이 앱은 외부 쇼핑몰 페이지도 띄우기 때문에, 외부 문서나 스택 아래에 깔린 웹뷰에는 답하지 않습니다. 거절당한 웹뷰는 예전처럼 쿠키로 재발급하므로, 손해는 요청 한 번입니다.

> 앱을 다시 켠 직후의 재발급 한 번은 남겼습니다.  
> Access Token을 SecureStore나 Keychain에 저장하지 않기 때문에 앱 메모리는 비어 있습니다. 첫 화면은 HttpOnly 쿠키로 세션을 복구하고, 그다음 웹뷰부터 토큰을 공유합니다.

## 401과 재발급의 순서를 지킨다

새 웹뷰의 로그인 확인과 API 401 처리는 같은 `refreshAccessToken` 경로로 모았습니다.

한 웹뷰가 먼저 새 토큰을 앱에 맡겼다면, 다른 웹뷰는 그 토큰을 받아 원래 요청만 한 번 다시 보냅니다.

같은 웹뷰 안에서 여러 요청이 동시에 401을 받으면 진행 중인 재발급 결과를 함께 기다립니다. 앞의 `renew`를 한 번 더 감싸서 처리했습니다.

```ts
function refreshAccessToken() {
  const revision = sessionRevision;

  if (refreshing?.revision === revision) {
    return refreshing.result;
  }

  const result = renew().finally(() => {
    if (refreshing?.revision === revision) refreshing = null;
  });

  refreshing = { revision, result };
  return result;
}
```

`refreshing` Promise가 같은 웹뷰 안의 요청을 한 줄로 세웁니다. 로그인이나 로그아웃으로 세션이 바뀌면 `sessionRevision`도 바뀌므로, 이전 세션에서 시작한 Promise를 새 세션이 재사용하지 않습니다.

여기에 응답 순서가 뒤섞이는 경우도 구분했습니다.

- **늦게 도착한 401:** 요청에 쓴 토큰과 현재 토큰이 다르면 이미 갱신된 상태입니다. 다시 재발급하지 않고 현재 토큰으로 요청만 재시도합니다.
- **로그아웃 뒤 도착한 응답:** 로그인 상태가 바뀔 때마다 `sessionRevision`을 올립니다. 재발급을 시작할 때와 응답을 받을 때 번호가 다르면 결과를 버립니다.
- **재발급 API의 401:** Refresh Token이 끝났다는 확정 응답이므로 세션을 비웁니다.
- **5초 타임아웃, 5xx, 네트워크 오류:** 세션 종료가 아니라 상태를 확인하지 못한 경우입니다. 로그아웃시키지 않고 다음 요청에서 다시 확인합니다.
- **인증 API 자체의 401:** 비밀번호 오류처럼 요청이 거절된 경우입니다. 재발급하지 않고 호출자에게 그대로 돌려줍니다.

## 결과: 첫 실행 한 번만 남았다

iOS 시뮬레이터를 모든 요청을 기록하는 목 API에 연결했습니다. 같은 순서로 화면을 열며 `POST /auth/reissue` 횟수를 비교했습니다.

| 동작 | 수정 전 | 수정 후 |
| :--- | ---: | ---: |
| 앱 첫 실행 | 1번 | 1번 |
| 보드 열기 → 뒤로 가기, 두 번 반복 | 2번 | 0번 |
| 상품 상세 열기 | 0번 | 0번 |

수정 뒤에는 앱을 처음 켤 때만 한 번 재발급했습니다. 보드 화면을 새 웹뷰로 두 번 열어도 추가 재발급은 없었습니다.

상품 상세는 로그인 확인 없이 열 수 있는 화면이라 수정 전에도 재발급하지 않았습니다.

> 목 API는 응답을 바로 반환합니다. 따라서 이 검증은 요청 횟수만 보여 주며, 수정 전후 응답 시간은 비교하지 않았습니다.

## 남은 한계

이번 수정이 앱 전체의 재발급을 완전히 한 줄로 세운 것은 아닙니다.

- **앱 전체 single flight는 아닙니다.** 두 웹뷰가 정확히 같은 순간 앱에서 토큰을 받지 못하면 각각 재발급할 수 있습니다.
- **효과는 앱 업데이트 뒤에 나타납니다.** 앱 코드가 바뀌었기 때문에 웹 배포만으로는 달라지지 않습니다. 구버전 앱은 `restore`가 계속 빈 값을 주므로 지금처럼 재발급하고, 깨지는 곳은 없습니다.
- **Android와 실제 사용자 수치는 아직 없습니다.** 배포 뒤 반복 재발급 비율과 다음 API까지 걸린 시간을 다시 측정해야 합니다.

현재는 앱이 맨 위의 웹뷰에만 토큰을 전달하고, API 요청도 대부분 그 화면에서 발생합니다. 이 조건에서는 동시 재발급 가능성이 낮다고 판단했습니다.

겹침이 다시 관측되면 재발급 권한을 앱에서 잠그거나, 서버가 Refresh Token 회전 경쟁을 안전하게 처리하도록 범위를 넓힐 예정입니다.

## 정리

- **원인은 토큰 만료가 아니라 웹뷰마다 분리된 JS 메모리였습니다.**
- **Refresh Token은 HttpOnly 쿠키에, Access Token은 메모리에 뒀습니다.**
- **앱은 실행 중에만 Access Token을 맡아 새 웹뷰에 전달합니다.**
- **앱에서 토큰을 못 받거나 1초 안에 답이 없으면 기존 쿠키 재발급으로 돌아갑니다.**
- **401, 네트워크 오류, 늦게 도착한 응답은 서로 다르게 처리합니다.**

웹뷰 한 장에서 맞았던 토큰 보관 방식도 여러 장을 쌓는 순간 공유 경계를 다시 설계해야 했습니다.
