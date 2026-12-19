import { getCourseProgress } from "./learning-progress";
import { topicCourses } from "../topic-catalog";
import { reviewCategories } from "../review-catalog";

type Track = "topic" | "project";
type AgentCourse = {
  id: string;
  name: string;
  path: string;
  code: string;
  description: string;
  track: Track;
};

const trackNames: Record<Track, string> = { topic: "技术专题", project: "项目课程" };

// 项目课程在这里增加一项；技术专题在 topic-catalog.ts 中维护。顶部选择器与侧栏会同步更新。
const projectCourses: Omit<AgentCourse, "track">[] = [
  {
    id: "codex",
    name: "Codex",
    path: "/codex",
    code: "OPENAI / RUST",
    description: "回合判停、两份账与安全三轴",
  },
  {
    id: "grok",
    name: "Grok Build",
    path: "/grok",
    code: "XAI / RUST",
    description: "单写者会话与两道安全门",
  },
  {
    id: "deepseek",
    name: "DeepSeek Harness",
    path: "/deepseek",
    code: "DEEPSEEK / TYPESCRIPT",
    description: "插件树、事件日志与可恢复循环",
  },
  {
    id: "pi",
    name: "Pi Agent",
    path: "/pi",
    code: "PI / TYPESCRIPT",
    description: "小内核守不变量，策略交给宿主",
  },
  {
    id: "opencode",
    name: "OpenCode",
    path: "/opencode",
    code: "OPENCODE / BUN",
    description: "持久收件箱与写前恢复",
  },
  {
    id: "openclaw",
    name: "OpenClaw",
    path: "/openclaw",
    code: "OPENCLAW / TYPESCRIPT",
    description: "常驻网关、证据落盘与回执",
  },
  {
    id: "hermes",
    name: "Hermes Agent",
    path: "/hermes",
    code: "HERMES / PYTHON",
    description: "回合租约、先记账与后台学习",
  },
  {
    id: "dify",
    name: "Dify",
    path: "/dify",
    code: "LANGGENIUS / PYTHON",
    description: "工作流、人工确认与外部任务恢复",
  },
];

const courses: AgentCourse[] = [
  ...topicCourses.map(({ id, name, code, description }) => ({ id, name, path: `/${id}`, code, description, track: "topic" as const })),
  ...projectCourses.map((course) => ({ ...course, track: "project" as const })),
];

function courseItems(currentId: string, track: Track): string {
  return courses
    .filter((course) => course.track === track)
    .map((course, index) => {
      const stats = getCourseProgress(course.id);
      return `
    <a class="series-option" href="${course.path}" ${course.id === currentId ? 'aria-current="page"' : ""}>
      <span class="series-index">${String(index + 1).padStart(2, "0")}</span>
      <span class="series-copy">
        <strong>${course.name}</strong>
        <small>${course.description}</small>
      </span>
      <span class="series-meta">
        <small>${course.code}</small>
        <b>${stats.totalCount} 章</b>
        <span class="series-progress-pill ${stats.percent === 100 ? "is-complete" : ""}" data-course-progress="${course.id}">${stats.completedCount}/${stats.totalCount} (${stats.percent}%)</span>
      </span>
    </a>`;
    })
    .join("");
}

function courseTabs(currentId: string, track: Track): string {
  const home = `<a href="/" ${currentId === "home" ? 'aria-current="page"' : ""}>全部课程</a>`;
  return home + courses.filter((course) => course.track === track).map((course, index) => `
    <a href="${course.path}" ${course.id === currentId ? 'aria-current="page"' : ""}>
      <span>${String(index + 1).padStart(2, "0")}</span>${course.name}
    </a>`).join("");
}

type Section = Track | "qa";
const sectionNames: Record<Section, string> = { topic: "技术专题", project: "项目课程", qa: "面试 QA" };
const sectionHome: Record<Section, string> = { topic: "/#topics", project: "/#cases", qa: "/#interview-qa" };
// 与首页顶栏同序：技术专题 → 项目课程 → 面试 QA。
const sectionOrder: Section[] = ["topic", "project", "qa"];

function qaItems(currentSlug: string): string {
  return reviewCategories.map(({ slug, title, questions, principles }, index) => `
    <a class="series-option series-review" href="/agent-applications/${slug}" ${slug === currentSlug ? 'aria-current="page"' : ""}>
      <span class="series-index">${String(index + 1).padStart(2, "0")}</span>
      <span class="series-copy"><strong>${title}</strong><small>${questions} 道题 · ${principles} 条心法</small></span>
    </a>`).join("");
}

function sectionItems(section: Section, currentId: string): string {
  return section === "qa" ? qaItems(currentId) : courseItems(currentId, section);
}

function sectionCount(section: Section): string {
  return section === "qa" ? `${reviewCategories.length} 组` : `${courses.filter((course) => course.track === section).length} 门`;
}

// 当前所在栏目：QA 页按路径识别，课程页按 body[data-agent]。
function locate(): { section?: Section; id: string } {
  const qa = window.location.pathname.replace(/\.html$/, "").replace(/\/$/, "").match(/\/agent-applications\/([^/]+)$/);
  if (qa) return { section: "qa", id: qa[1] };
  const id = document.body.dataset.agent ?? "";
  return { section: courses.find((course) => course.id === id)?.track, id };
}

export function initSeriesNav(): void {
  const { section: currentSection, id: currentId } = locate();
  const current = courses.find((course) => course.id === currentId);
  const track: Track = current?.track ?? "project";
  const ordered = currentSection ? [currentSection, ...sectionOrder.filter((s) => s !== currentSection)] : sectionOrder;
  const compact = matchMedia("(max-width: 760px)");

  // QA 的 slug 和技术专题的 id 有重名（memory、tools、multi-agent），只在当前栏目里标记“当前页”。
  const panel = (section: Section) => `
            <div class="series-panel-head"><a href="${sectionHome[section]}">${sectionNames[section]}</a><small>${sectionCount(section)}</small></div>
            ${section === "topic" ? '<div class="series-try"><a href="/night">带 Agent 去观星</a><a href="/start">查一次退票费</a></div>' : ""}
            <nav aria-label="选择${sectionNames[section]}">${sectionItems(section, section === currentSection ? currentId : "")}</nav>`;

  const renderNav = () => {
    document.querySelectorAll<HTMLElement>("[data-series-nav]").forEach((root) => {
      const variant = root.dataset.variant ?? "top";
      root.classList.remove("series-nav-top", "series-nav-tabs");
      root.classList.add("series-nav", `series-nav-${variant}`);

      if (variant === "tabs") {
        root.innerHTML = `<nav class="course-tabs" aria-label="选择 Agent 课程"><span class="label-mono">${trackNames[track]}</span>${courseTabs(currentId, track)}</nav>`;
        return;
      }

      // 宽屏：三个栏目各一个下拉，任何页面都能一步跳到别的栏目。窄屏：合成一个“目录”。
      const menus = compact.matches ? "" : sectionOrder.map((section) => `
        <details class="series-menu site-menu" ${section === currentSection ? "data-current" : ""}>
          <summary aria-label="${sectionNames[section]}${section === currentSection ? "（当前栏目）" : ""}"><span class="site-menu-label">${sectionNames[section]}</span><span class="series-chevron" aria-hidden="true">⌄</span></summary>
          <div class="series-panel">${panel(section)}
          </div>
        </details>`).join("");
      const currentName = currentSection === "qa" ? reviewCategories.find(({ slug }) => slug === currentId)?.title : current?.name;
      // Build only one copy of the 22 links and their local progress records.
      root.innerHTML = !compact.matches
        ? `<nav class="site-nav" aria-label="全站栏目">${menus}</nav>`
        : `
        <details class="series-menu series-menu-compact">
          <summary aria-label="打开全站目录">
            <span class="series-summary-label">${currentSection ? sectionNames[currentSection] : "目录"}</span>
            <strong>${currentName ?? "全部栏目"}</strong>
            <span class="series-chevron" aria-hidden="true">⌄</span>
          </summary>
          <div class="series-panel">${ordered.map(panel).join("")}
          </div>
        </details>`;

      root.querySelectorAll<HTMLDetailsElement>("details").forEach((details) => {
        details.addEventListener("toggle", () => {
          if (!details.open) return;
          document.querySelectorAll<HTMLDetailsElement>(".series-menu[open]").forEach((other) => {
            if (other !== details) other.open = false;
          });
        });
      });
    });
  };

  renderNav();
  compact.addEventListener("change", renderNav);

  document.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof Node)) return;
    document.querySelectorAll<HTMLDetailsElement>(".series-menu[open]").forEach((details) => {
      if (!details.contains(target)) details.open = false;
    });
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    document.querySelectorAll<HTMLDetailsElement>(".series-menu[open]").forEach((details) => {
      details.open = false;
      details.querySelector<HTMLElement>("summary")?.focus();
    });
  });

  // 学习进度变化时只刷新课程下拉中的摘要；顶部 Tabs 保持安静。
  window.addEventListener("learning-progress-update", () => {
    courses.forEach((c) => {
      const stats = getCourseProgress(c.id);
      document.querySelectorAll<HTMLElement>(`[data-course-progress="${c.id}"]`).forEach((el) => {
        el.textContent = `${stats.completedCount}/${stats.totalCount} (${stats.percent}%)`;
        el.classList.toggle("is-complete", stats.percent === 100);
      });
    });
  });
}
