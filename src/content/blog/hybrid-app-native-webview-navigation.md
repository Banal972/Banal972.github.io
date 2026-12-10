---
title: "하이브리드 앱의 화면 이동은 어떻게 설계할까?"
date: 2026-12-10
categories: ["Native"]
tags: ["React Native", "Expo", "WebView", "iOS", "내비게이션"]
draft: false
---

이미 잘 돌아가는 웹 서비스가 있는데 앱도 있어야 하는 상황, 생각보다 자주 만납니다.  
저 역시 운영 중인 Next.js 사이트를 Expo 웹뷰로 감싸 iOS·안드로이드 하이브리드 앱으로 내놓게 됐습니다.

기능은 금방 다 붙었는데, 막상 써 보니 **앱 같지가 않았습니다.**

## 왜 굳이 하이브리드 앱이었을까?

웹은 이미 있었으니, 앱이 필요한 이유는 웹이 못 하는 것들이었습니다.

- **앱 푸시.** 새 소식이 올라오면 바로 알려야 합니다. iOS 웹 푸시는 홈 화면에 추가해야만 동작하는데, 그걸 사용자에게 시키기는 어렵습니다.
- **애플 로그인.** iOS 앱에 다른 소셜 로그인을 넣으면 애플 로그인도 넣어야 합니다.
- **스토어.** 사용자는 결국 "앱"을 찾습니다.

화면을 전부 네이티브로 다시 만들 이유는 없었습니다. 그래서 원칙을 하나 정했습니다.

> **화면은 웹이 그린다. 앱은 웹이 못 하는 것만 한다.**

이렇게 해 두면 화면을 고칠 때 앱 심사 없이 웹 배포만으로 바로 반영됩니다.  
앱 업데이트는 푸시나 로그인처럼 네이티브 기능이 바뀔 때만 하면 되고요.

## 웹과 앱은 어떻게 대화할까?

웹과 앱은 `postMessage` 로 메시지를 주고받습니다. 저는 모노레포에 패키지를 하나 더 만들어 이 약속을 모아 뒀습니다.

```bash
apps/web             웹 (Next.js)
apps/mobile          앱 (Expo) — 웹을 웹뷰로 띄운다
packages/app-bridge  웹 ↔ 앱 메시지 타입 (의존성 0)
```

메시지 모양이 한쪽에서만 바뀌면 앱이 깨집니다. 그래서 메시지 타입은 `packages/app-bridge` 에만 정의하고, 웹과 앱이 같이 import 합니다.

이 패키지에서 지킨 규칙이 두 가지 있습니다.

**의존성을 하나도 두지 않습니다.**  
앱 번들러(Metro)가 이 패키지를 그대로 묶기 때문에, `next` 나 Firebase 웹 SDK 같은 웹 전용 코드가 하나라도 딸려 오면 앱 번들이 깨집니다. 같은 이유로 앱에서는 다른 웹용 공용 패키지를 못 쓰게 막았습니다.

**메시지는 추가만 합니다.**  
웹은 배포하면 바로 바뀌지만, 앱은 사용자가 업데이트해야 바뀝니다. 이미 깔린 구버전 앱이 있으니 기존 메시지를 지우거나 모양을 바꾸지 않고, 새 타입을 추가하는 것만 허용했습니다.

### 웹은 "지금 앱 안이다"를 어떻게 알까?

두 가지를 같이 씁니다.

- 웹뷰 User-Agent 끝에 `MyApp/<버전> (ios|android)` 를 붙입니다.
- 문서가 그려지기 **전에** `<html data-app="ios">` 속성을 심습니다.

두 번째가 중요합니다. 앱에서는 웹의 하단 내비게이션을 숨겨야 하는데, 이걸 JS 로 판단하면 첫 화면에 내비가 잠깐 보였다가 사라집니다. 속성을 먼저 심어 두고 CSS 로 숨기면 첫 프레임부터 깔끔합니다.

```tsx
<WebView
  source={{ uri: ORIGIN }}
  injectedJavaScriptBeforeContentLoaded={`
    document.documentElement.setAttribute("data-app", "${Platform.OS}");
    true;
  `}
/>
```

```css
html[data-app] .web-bottom-nav {
  display: none;
}
```

## 앱이 맡은 건 무엇일까?

원칙대로 웹이 못 하는 것만 네이티브로 옮겼습니다.

| 기능      | 어떻게                                          |
| ------- | -------------------------------------------- |
| 앱 푸시    | 앱이 FCM 토큰을 받아 웹에 넘기고, 서버 등록은 웹이 합니다          |
| 애플 로그인  | 네이티브 시트로 `identityToken` 만 받고, 서버 호출은 웹이 합니다 |
| 외부 앱 연결 | 메신저·본인인증 앱 링크는 웹뷰가 아니라 시스템으로 넘깁니다            |
| 하단 탭    | 네이티브 탭바. 지금 탭을 보여 줄 화면인지는 웹이 알려 줍니다          |

로그인과 API 요청을 **웹뷰가 직접** 하게 한 데는 이유가 있습니다.  
세션 쿠키가 웹뷰 쿠키 저장소에 있어서, 앱에서 `fetch` 하면 로그인 안 된 요청이 됩니다. 그래서 애플 로그인도 네이티브는 토큰만 받아 넘기고, 실제 로그인은 웹이 합니다.

그리고 남은 하나가 이 글의 본론인 **화면 이동**입니다.

## 왜 앱 같지 않았을까?

첫 버전은 웹뷰 한 장이 모든 화면을 맡았습니다. 상품 목록에서 상세를 눌러도 웹 안에서 페이지만 바뀌었죠.

기능은 다 되는데 **밀려 들어오는 전환도, 스와이프 뒤로가기도 없었습니다.**  
제가 "앱 같지 않다"고 느낀 건 결국 이 두 가지였습니다.

![웹뷰 한 장에서는 목록에서 상세로 웹 경로만 바뀐다. 네이티브 스택에서는 목록 위에 상세 화면을 쌓고, 뒤로 갈 때 상세를 내려 목록으로 돌아간다.](/assets/img/hybrid-webview-navigation/web-history-and-native-stack.png)

그래서 화면을 여닫는 일을 네이티브 스택에 맡겼습니다. Expo Router 의 `Stack` 이고, iOS 에서는 UIKit 내비게이션이 그대로 동작합니다. [Expo Router의 스택과 화면 이동](https://docs.expo.dev/router/basics/navigation/)

목록 위에 상세를 올리면(`push`) 보던 목록이 아래에 남고, 상세를 닫으면(`pop`) 그 목록이 다시 보입니다.

다만 모든 이동을 스택에 올리지는 않았습니다. 목록에서 필터를 바꾸거나 상세 안에서 탭을 고르는 건 웹에 뒀습니다. 필터 하나 누를 때마다 화면을 새로 쌓을 이유는 없으니까요.

## 이동 요청은 누가 보낼까?

![상품 목록의 웹에서 상세 경로를 담은 이동 요청을 보내면 앱이 받아 네이티브 스택에 상세 화면을 쌓는다.](/assets/img/hybrid-webview-navigation/web-to-native-bridge.png)

흐름은 이렇습니다.

1. 웹에서 링크를 누르면 직접 이동하지 않고 `navigation.push(path)` 메시지를 보냅니다.
2. 앱이 새 화면을 쌓고, 그 화면에 웹뷰를 하나 더 띄워 그 경로를 엽니다.
3. 뒤로가기는 웹 버튼(`navigation.back`), iOS 스와이프, 안드로이드 뒤로 버튼 모두 **네이티브 스택이 닫습니다.**

3번에서 웹 뒤로 버튼이 `history.back()` 을 하면 안 됩니다.  
스택 위에 상세가 남은 채 웹뷰 방문 기록만 되돌아가서, 아래 목록은 계속 가려져 있게 됩니다. 그래서 웹 버튼도 앱에 닫아 달라고 요청하게 했습니다.

### 웹에서 이동 요청 보내기

가상의 글 목록으로 예를 들어 보겠습니다. 일반 브라우저에서는 평소처럼 `href` 로 이동하고, 웹뷰 안에서 눌렀을 때만 클릭을 가로채 메시지를 보냅니다.

```tsx
type BridgeWindow = Window & {
  ReactNativeWebView?: { postMessage(message: string): void };
};

export function ArticleLink({ id }: { id: string }) {
  return (
    <a
      href={`/articles/${encodeURIComponent(id)}`}
      onClick={(event) => {
        const bridge = (window as BridgeWindow).ReactNativeWebView;
        if (!bridge) return;

        event.preventDefault();
        const message = { type: "openArticle", id };
        bridge.postMessage(JSON.stringify(message));
      }}
    >
      글 읽기
    </a>
  );
}
```

### 앱에서 받아 화면 쌓기

앱은 `onMessage` 로 받아 `/article/[id]` 를 스택에 올립니다.

```tsx
import { useNavigation, useRouter } from "expo-router";
import { WebView } from "react-native-webview";

const ORIGIN = "https://reader.example";

function getArticleId(raw: string): string | null {
  try {
    const message = JSON.parse(raw);
    if (message?.type !== "openArticle") return null;
    return typeof message.id === "string" && /^\d{1,8}$/.test(message.id)
      ? message.id
      : null;
  } catch {
    return null;
  }
}

export function ArticleListScreen() {
  const navigation = useNavigation();
  const router = useRouter();

  return (
    <WebView
      source={{ uri: `${ORIGIN}/articles` }}
      originWhitelist={[ORIGIN]}
      onMessage={({ nativeEvent }) => {
        if (!navigation.isFocused()) return;
        if (!nativeEvent.url.startsWith(`${ORIGIN}/`)) return;

        const id = getArticleId(nativeEvent.data);
        if (id) {
          router.push({ pathname: "/article/[id]", params: { id } });
        }
      }}
    />
  );
}
```

두 군데를 확인하고 있습니다.

- `navigation.isFocused()` — 스택 아래 깔린 화면의 웹뷰가 보낸 요청은 무시합니다.
- 메시지 출처와 형식 — 경로는 앱이 정하고, 메시지에서는 요청 종류와 ID 만 받습니다.

참고로 `onMessage` 를 달아야 웹에 `window.ReactNativeWebView.postMessage` 가 생깁니다. [React Native WebView 브릿지 문서](https://github.com/react-native-webview/react-native-webview/blob/master/docs/Guide.md#the-windowreactnativewebviewpostmessage-method-and-onmessage-prop)

## 웹뷰가 여러 장이 되면 뭐가 달라질까?

화면마다 웹뷰가 생기면서 생각 못 한 문제가 두 개 나왔습니다.

### 돌아왔더니 목록이 옛날 값이었다

**웹뷰마다 데이터 캐시가 따로**입니다.  
상세에서 신청하고 돌아와도, 목록 웹뷰는 자기가 들고 있던 옛날 값을 그대로 보여 줬습니다.

그래서 앞 화면이 다시 보이면 앱이 `screen.focused` 를 보내고, 웹은 그 신호를 받아 쿼리를 다시 가져오게 했습니다.

### 안드로이드에서 로고를 누르면 하단 탭이 사라졌다

안드로이드 웹뷰는 웹이 `pushState`·`replaceState` 로 주소 기록만 바꿔도 `onLoadStart` 를 보냅니다.  
앱은 이걸 "새 페이지가 열렸다"로 보고 웹에서 받은 상태를 지웠는데, 그 바람에 홈에서 로고를 누르면 하단 탭이 사라졌습니다.

`onLoadStart` 를 믿지 않기로 했습니다. 문서 시작 스크립트에서 `document.started` 를 직접 보내게 하고, **진짜 새 문서일 때만** 상태를 지우게 바꿨습니다.

## 다른 앱들은 어떻게 할까?

- **Basecamp** 는 Turbo-iOS 로 웹 링크를 받아 네이티브 화면과 웹뷰 중 어디에 열지 정합니다. 제 앱에서는 웹이 브릿지 메시지를 보내고 Expo Router 가 화면을 엽니다. [37signals 개발 블로그](https://dev.37signals.com/speeding-up-mobile-development-with-turbo/)
- **Shopify** 는 2025년 공개 사례에서 자체 `TransportableView` 로 웹뷰를 화면 사이에 옮깁니다. 저도 같은 아이디어를 다음 글에서 씁니다. [Shopify Mobile Bridge](https://shopify.engineering/mobilebridge-native-webviews)
- **토스뱅크** 공개 사례에서도 웹뷰가 브릿지로 앱에 요청을 보냅니다. 이 글에서는 그 요청을 화면 열기와 닫기에 연결했습니다. [토스뱅크 개발 사례](https://toss.tech/article/52999)

## 정리

- **화면은 웹이, 화면을 여닫는 건 앱이.** 내용은 웹 배포로 고치고, 전환과 스와이프 뒤로가기는 네이티브 스택에 맡깁니다.
- **뒤로가기는 한 곳에서.** 웹 버튼도 `history.back()` 대신 앱에 닫아 달라고 요청해야 스택과 어긋나지 않습니다.
- **브릿지 메시지는 추가만.** 구버전 앱이 계속 살아 있다는 걸 잊으면 안 됩니다.
- **웹뷰가 여러 장이면 캐시도 여러 벌.** 돌아온 화면에는 다시 보인다는 신호를 줘야 합니다.

화면 이동을 앱으로 옮기고 나서야 처음으로 "앱 같다"는 말을 들었습니다.