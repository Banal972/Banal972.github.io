import { defineCollection, z } from "astro:content";
import { glob } from "astro/loaders";
import { PROJECT_CATEGORY, PROJECTS } from "./consts";

const blog = defineCollection({
  loader: glob({
    base: "./src/content/blog",
    pattern: "**/*.md",
    // 기본 generateId 는 파일명을 소문자 슬러그로 바꾼다.
    // 그러면 `/posts/sprintDay/` 같은 기존 URL 이 깨지므로 파일명을 그대로 쓴다.
    generateId: ({ entry }) => entry.replace(/\.md$/, ""),
  }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    /** 수정일. 없으면 목록에서 date 를 쓴다. */
    updated: z.coerce.date().optional(),
    /** 비워두면 본문 앞부분에서 자동 생성한다. */
    description: z.string().optional(),
    /** 주제 축은 하나만 쓴다. 세부 키워드는 tags 로 내린다. */
    categories: z.array(z.string()).max(1).default([]),
    tags: z.array(z.string()).default([]),
    /** 프로젝트 회고일 때만 쓴다. `src/consts.ts` 의 PROJECTS 키. */
    project: z
      .string()
      .refine((key) => Object.hasOwn(PROJECTS, key), {
        message: "src/consts.ts 의 PROJECTS 에 없는 프로젝트입니다",
      })
      .optional(),
    /** `/assets/img/...` 처럼 public 기준 절대 경로 */
    heroImage: z.string().optional(),
    heroAlt: z.string().optional(),
    draft: z.boolean().default(false),
    /** 홈 상단 고정 */
    pin: z.boolean().default(false),
  }).refine((d) => !d.project || d.categories[0] === PROJECT_CATEGORY, {
    message: `project 를 쓰는 글의 categories 는 ["${PROJECT_CATEGORY}"] 여야 합니다`,
  }),
});

export const collections = { blog };
