/** 사이트 전역 설정. UI 손볼 때 여기부터 보면 된다. */
export const SITE = {
  title: "Banal.log",
  tagline: "개발자의 회고록",
  description: "개발하며 마주친 문제와 그 해결 과정을 기록합니다.",
  url: "https://banal972.github.io",
  lang: "ko",
  locale: "ko_KR",
  author: {
    name: "SPBABO",
    /** 왼쪽 메뉴 프로필에 나오는 한 줄 소개. \u00a0 는 그 자리에서 줄이 안 바뀌게 하는 공백이다. */
    bio: "혼자 이것저것 만들면서, 그동안 안\u00a0적었던 것들을 적습니다.",
    email: "spbabo972@gmail.com",
    avatar: "/assets/img/profile.jpg",
    github: "https://github.com/Banal972",
  },
  postsPerPage: 10, // Chirpy 의 paginate 값과 동일 — /page2/~/page4/ 를 그대로 유지하기 위함
} as const;

/** 사이트 검증 코드 (Chirpy `_includes/head.html` 에서 그대로 옮겨옴) */
export const VERIFICATION = {
  google: "n8GkpWjGn1i35b5XQXpN5r446B6YvW0nw7N6Qcef7Fo",
  naver: "62539551f3bf798f4509e12bf417f4a479576b32",
} as const;

/** Google AdSense. dev 서버에서는 로드하지 않는다. */
export const ADSENSE = {
  client: "ca-pub-2915330933826179",
} as const;

/**
 * Google Analytics 4. dev 서버에서는 로드하지 않는다.
 * 애드센스 클릭·수익은 여기서 이벤트로 못 잡는다(광고가 교차 출처 iframe 이라).
 * GA4 관리 > 제품 링크 > AdSense 연결로 '게시자 광고' 보고서에서 본다.
 */
export const GA = {
  id: "G-13N826ETTF",
} as const;

export const NAV = [
  { label: "홈", href: "/" },
  { label: "카테고리", href: "/categories/" },
  { label: "태그", href: "/tags/" },
  { label: "아카이브", href: "/archives/" },
  { label: "소개", href: "/about/" },
] as const;

/**
 * 카드/칩에 쓰는 카테고리 표시 설정.
 * 여기 없는 카테고리는 자동으로 회색 기본값을 쓴다.
 */
export const CATEGORY_META: Record<string, { label: string; hue: number }> = {
  Native: { label: "React Native", hue: 265 },
  Nextjs: { label: "Next.js", hue: 220 },
  React: { label: "React", hue: 199 },
  Backend: { label: "백엔드", hue: 12 },
  Foundation: { label: "기초·개념", hue: 160 },
  Blog: { label: "회고록", hue: 340 },
  Javascript: { label: "JS · TS", hue: 45 },
  Flutter: { label: "Flutter", hue: 205 },
  Etc: { label: "Etc", hue: 210 },
};

/**
 * 왼쪽 메뉴의 묶음. 여기 없는 카테고리는 묶음 없이 맨 아래에 나온다.
 * 카테고리가 하나뿐이면 label 을 생략하고 한 단계로 보여준다.
 */
export const CATEGORY_GROUPS: { label?: string; categories: string[] }[] = [
  { label: "프론트엔드", categories: ["Nextjs", "React", "Javascript"] },
  { label: "앱", categories: ["Native", "Flutter"] },
  { categories: ["Backend"] },
  { categories: ["Foundation"] },
  { categories: ["Blog"] },
];

/** 프로젝트 회고가 들어가는 카테고리(회고록). 메뉴에서 이 아래에 프로젝트가 붙는다. */
export const PROJECT_CATEGORY = "Blog";

/**
 * 회고록을 쓰는 프로젝트. 키가 `/projects/<키>/` 주소이자 글 frontmatter 의 `project` 값이다.
 * 글이 한 편도 없는 프로젝트는 화면에 나오지 않는다.
 *
 * 예) "my-app": { label: "내 앱", description: "무엇을 만드는지 한 줄", period: "2026.09 ~ 진행 중" },
 */
export const PROJECTS: Record<
  string,
  { label: string; description: string; period?: string }
> = {};
