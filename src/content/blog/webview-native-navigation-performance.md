---
title: "웹뷰를 미리 띄워도 빨라지지 않던 이유"
date: 2026-12-27
description: "미리 띄운 웹뷰를 상세 화면으로 옮겨 상품을 누른 뒤 웹 주소가 바뀌기까지 걸리는 시간을 줄였습니다. 뒤로 갈 때 목록이 비던 구간을 캡처로 가렸다가 결국 뺀 과정도 적었습니다."
heroImage: "/assets/img/hybrid-webview-navigation/webview-prewarming-thumbnail.png"
heroAlt: "왼쪽 스마트폰의 빈자리에서 나온 웹 페이지 한 장이 오른쪽 스마트폰 화면으로 옮겨 가는 일러스트"
categories: ["Native"]
tags: ["React Native", "Expo", "WebView", "iOS", "성능 최적화"]
draft: false
---

상품을 누른 뒤 웹뷰의 주소가 상세 경로로 바뀌기까지 **1.9\~2.4초**가 걸렸습니다. 미리 띄워 둔 웹뷰를 상세 화면으로 옮기자 같은 구간이 **0.06\~0.13초**로 줄었습니다.

> 실기기가 아니라 iOS 시뮬레이터에 로컬 프로덕션 빌드를 올려 잰 값입니다.  
> 상품을 누른 순간부터 웹 경로가 바뀐 순간까지를 앱 로그로 쟀는데, 정확히는 누른 직후 앱이 웹의 이동 요청을 받아 처리할 때부터입니다. 상품 데이터를 불러오거나 화면 전환 애니메이션이 끝나는 시간까지는 들어 있지 않습니다.

[하이브리드 앱의 화면 이동은 어떻게 설계할까?](/posts/hybrid-app-native-webview-navigation/)에서는 iOS 스와이프 뒤로가기를 쓰기 위해 상세 화면을 네이티브 스택에 올렸습니다. 목록은 스택 아래에 남았고, 상품을 누를 때마다 상세 화면에서 새 웹뷰가 웹 앱을 처음부터 띄웠습니다.

## 미리 띄웠는데 왜 그대로였을까?

처음엔 `router.prefetch`로 화면을 준비하고 1.5초쯤 기다리면 그사이에 웹도 뜰 줄 알았습니다. 로그를 찍어 보니 1.5초를 다 기다리고 상세 화면을 연 뒤에야 웹뷰가 로딩을 시작했습니다.

> **`router.prefetch`란?**  
> 이동할 화면을 뒤에서 미리 준비해 두는 Expo Router 기능입니다. `router.prefetch("/article/1")`처럼 부르면 화면은 그대로 둔 채 다음 화면을 먼저 렌더링해 둡니다. [Expo Router 문서](https://docs.expo.dev/versions/latest/sdk/router/)

당시 사용하던 `react-native-webview` 14.0.1의 iOS 코드를 보니, `didMoveToWindow`에서 뷰가 윈도우에 붙어 있고 기존 인스턴스가 없을 때 `WKWebView`를 만들었습니다. 제 앱에서는 화면을 미리 준비해도 이 시점이 앞당겨지지 않았습니다. [react-native-webview iOS 소스](https://github.com/react-native-webview/react-native-webview/blob/v14.0.1/apple/RNCWebViewImpl.m#L515-L519)

> **`didMoveToWindow`란?**  
> iOS에서 뷰가 속한 윈도우가 바뀌면 불리는 메서드입니다. 윈도우는 앱 화면을 담는 가장 바깥 틀이라, 뷰가 여기에 붙어야 화면에 나올 수 있습니다. `router.prefetch`로 준비한 화면은 아직 윈도우에 붙지 않아서 웹뷰도 만들어지지 않았습니다. [Apple 개발자 문서](<https://developer.apple.com/documentation/uikit/uiview/didmovetowindow()>)

1.5초 대기를 빼도 상세 주소가 바뀌기까지 약 2초가 걸렸습니다. 로컬 서버 로그에 찍힌 렌더 시간은 약 **30ms**였습니다. 그래서 새 웹뷰에서 웹 앱을 다시 띄우는 과정을 사용자가 상품을 누르기 전에 끝내 보기로 했습니다.

## 켜 둔 웹뷰를 옮겨 오면 어떨까?

힌트는 앞서 화면 이동 글에서 잠깐 소개한 Shopify에 있었습니다.

Shopify 앱은 웹뷰를 미리 띄워 두고, 화면이 바뀌면 **그 웹뷰를 새 화면으로 옮깁니다.** 새로 만들지 않으니 다시 로딩할 일도 없습니다. [Shopify의 Mobile Bridge 사례](https://shopify.engineering/mobilebridge-native-webviews)

저도 같은 방법을 써 봤습니다.

![변경 전에는 상품을 누른 뒤 새 웹뷰에서 웹 앱을 띄워, 웹 경로가 바뀌기까지 1.9\~2.4초가 걸린다. 변경 후에는 누르기 전에 대기 웹뷰에서 웹 앱을 미리 띄워 두고, 누르면 그 웹뷰를 옮겨 0.06\~0.13초가 걸린다.](/assets/img/hybrid-webview-navigation/webview-press-timeline.excalidraw.png)

순서는 이렇습니다.

1. 눈에 보이지 않는 스택 뒤쪽에 **대기용 웹뷰 한 장**을 붙여 둡니다. 윈도우에 붙어 있으니 로딩이 바로 시작됩니다.
2. 이 웹뷰는 빈 대기 페이지를 열어 둡니다. 웹 앱을 띄우는 일은 여기서 끝납니다.
3. 상품을 누르면 `react-native-teleport`로 웹뷰를 상세 화면에 옮깁니다.
4. 동시에 앱이 상세 경로를 보내고, 웹은 페이지만 바꿉니다.

> **`react-native-teleport`란?**  
> 이미 그려진 네이티브 뷰를 다른 자리로 옮겨 주는 React Native 라이브러리입니다. 뷰를 새로 만들지 않고 그대로 옮기기 때문에, 웹뷰에 떠 있던 페이지도 다시 로딩되지 않습니다. [react-native-teleport 문서](https://kirillzyusko.github.io/react-native-teleport/)

4번에서는 `router.push`가 아니라 `router.replace`를 썼습니다. 대기 페이지가 방문 기록에 남으면, 뒤로 갈 때 빈 페이지가 다시 나올 수 있기 때문입니다.

### 웹뷰를 옮기는 코드

`react-native-teleport`에서는 두 가지만 알면 됩니다.

- **`Portal`**: 옮길 뷰를 감쌉니다.
- **`PortalHost`**: 뷰가 도착할 자리입니다.

`Portal`의 `hostName`을 바꾸면, 안에 있던 웹뷰가 그 이름의 `PortalHost`로 옮겨 갑니다. [Teleport의 `Portal` 문서](https://kirillzyusko.github.io/react-native-teleport/docs/api/components/portal)

아래는 옮기는 부분만 남긴 예제입니다. 버튼을 누르면 웹뷰가 `parking`에서 `article`로 이동합니다.

```tsx
import { useState } from "react";
import { Button, View } from "react-native";
import { Portal, PortalHost, PortalProvider } from "react-native-teleport";
import { WebView } from "react-native-webview";

const parkedPage = { uri: "https://reader.example/standby" };

export function TeleportDemo() {
  const [host, setHost] = useState<"parking" | "article">("parking");

  return (
    <PortalProvider>
      <View style={{ flex: 1 }}>
        <Button
          title="웹뷰 옮기기"
          onPress={() => setHost("article")}
        />
        <PortalHost name="parking" style={{ flex: 1 }} />
        <PortalHost name="article" style={{ flex: 1 }} />

        <Portal hostName={host}>
          <WebView source={parkedPage} />
        </Portal>
      </View>
    </PortalProvider>
  );
}
```

실제 앱에서는 `parking`이 스택 뒤쪽에, `article`이 새로 열린 상세 화면에 있습니다.

### 로딩 화면이 사라지지 않았다

웹이 상세 페이지로 바뀌는 동안에는 로딩 화면으로 덮어 둡니다. 처음에는 **상세 경로에 도착하면** 걷도록 했습니다.

그런데 로그인이 필요한 페이지에서 문제가 생겼습니다. 웹이 로그인 화면으로 넘어가 버리니 상세 경로에는 도착하지 않고, 로딩 화면이 계속 남았습니다.

그래서 기준을 **대기 페이지를 벗어나면**으로 바꿨습니다. 이제 어디로 넘어가든 로딩 화면이 걷힙니다.

### 대기 웹뷰는 한 장만 둔다

웹뷰를 많이 띄워 둘수록 메모리를 더 쓰니, 대기용은 한 장으로 정했습니다. 대신 몇 가지 규칙이 필요했습니다.

- **다음 웹뷰는 화면 전환이 끝난 뒤에 준비합니다.** 전환 애니메이션과 겹치지 않게 하기 위해서입니다.
- **닫은 웹뷰는 버리지 않고 다시 씁니다.** 이때 포커스 신호를 보내 웹이 데이터를 새로 받게 합니다.
- **방문 기록이 남은 웹뷰는 버립니다.** 다시 쓰면 뒤로 가기가 이전 페이지로 향할 수 있습니다.
- **준비된 웹뷰가 없으면 새로 띄웁니다.** 상품을 빠르게 연달아 열면 예전처럼 기다릴 수 있습니다.

## 뒤로 갈 때는 왜 화면이 비었을까?

여는 건 빨라졌는데, 이번에는 닫을 때가 눈에 걸렸습니다. 상세를 닫으면 목록이 **2\~3프레임** 동안 비어 보였습니다.

iOS는 위에 화면이 쌓이면 아래 화면을 떼어 냈다가, 돌아올 때 다시 붙입니다. 그래서 목록 웹뷰가 다시 그려질 때까지 빈 화면이 보였습니다.

### 캡처로 가려 봤다

Hotwire Native는 화면을 전환하는 동안 웹뷰 대신 캡처를 보여 줍니다. 이 방식을 가져왔습니다. [Hotwire Native iOS 레퍼런스](https://native.hotwired.dev/ios/reference) · [`VisitableView` 구현](https://github.com/hotwired/hotwire-native-ios/blob/main/Source/Turbo/Visitable/VisitableView.swift)

1. 목록을 떠나기 전에 `react-native-view-shot`으로 화면을 캡처합니다.
2. 돌아올 때 그 이미지를 목록 위에 덮습니다.
3. 전환이 끝나면 걷어 냅니다.

기본 `Image`로는 여전히 빈 화면이 보였지만, `expo-image`로 바꾸자 사라졌습니다. 시뮬레이터에서 30fps로 녹화해 보니 **세 번 모두 빈 프레임이 0개**였습니다.

### 이번엔 화면이 멈췄다

여기서 끝난 줄 알았는데, 실기기에서 다른 문제가 나왔습니다.

상세를 스와이프로 닫으면 목록이 **약 2초 동안 멈춰** 있다가, 스크롤된 위치로 툭 튀었습니다.

녹화를 한 프레임씩 넘겨 보니 멈춰 있던 건 목록이 아니라 **캡처**였습니다. 손가락은 캡처 아래에 있는 진짜 목록을 스크롤하고 있었고요.

캡처가 늦게 걷힌 이유는 타이머 두 개가 엉켰기 때문입니다.

- 전환이 끝나면(`transitionEnd`) **0.1초** 뒤에 걷습니다.
- 그 신호를 놓칠 때를 대비해, 화면이 포커스를 받으면(`focus`) **1.5초** 뒤에도 걷습니다.

스와이프로 돌아오면 `focus`가 `transitionEnd`보다 늦게 옵니다. 그래서 0.1초 타이머가 1.5초 타이머로 바뀌어 버렸습니다.

### 결국 캡처를 뺐다

먼저 시간을 정해 두는 대신, 웹뷰가 다시 그려졌다는 신호를 받고 걷게 해 봤습니다. 멈추는 시간은 줄었지만 **멈춘 그림이 보이는 순간은 여전히 있었습니다.**

그래서 빈 화면이 왜 생겼는지부터 다시 따져 봤습니다. 제가 내린 결론은, 돌아오는 순간에 새 웹뷰를 만들고 웹 앱까지 띄우던 게 문제였다는 것입니다.

그런데 이 일은 이미 없어진 뒤였습니다. 닫은 웹뷰를 다시 쓰고, 다음 웹뷰는 전환이 끝난 뒤에 준비하도록 바꿨으니까요.

캡처를 빼고 iPhone 14 Pro에서 확인해 보니 목록은 깜빡이지 않았고, 돌아오자마자 스크롤도 됐습니다.

> 이 결과는 눈으로 확인한 것입니다.  
> 앞에서 말한 빈 프레임 0개는 캡처를 덮었을 때 시뮬레이터에서 잰 값입니다.

## 아직 확인하지 못한 것

- **실기기에서 걸리는 시간.** 0.06\~0.13초는 대기 웹뷰가 준비된 상태에서 시뮬레이터로 잰 값입니다.
- **대기 웹뷰가 쓰는 메모리.** 한 장이 늘 떠 있으니 실기기에서 재 봐야 합니다.
- **상품을 연달아 열 때.** 새 웹뷰를 띄우게 되는 경우가 얼마나 잦은지 아직 모릅니다.
- **캡처를 뺀 뒤의 빈 프레임.** 프레임 단위로는 다시 재지 않았고, 오래된 아이폰에서도 보지 못했습니다.

## 정리

- **화면을 미리 준비해도 웹뷰는 켜지지 않습니다.** `WKWebView`는 뷰가 윈도우에 붙을 때 만들어집니다.
- **새로 띄우지 말고 옮기면 됩니다.** 켜 둔 웹뷰를 옮기자 1.9\~2.4초가 0.06\~0.13초로 줄었습니다.
- **가리기 전에 원인부터 봐야 합니다.** 캡처는 빈 화면을 가렸지만, 대신 화면이 멈춰 보였습니다.
