// Static editorial annotations. This module is used only by Vite and never
// shipped as JavaScript. Do not annotate quotations, challenges or tool output.
const notes = new Map([
  ["宿主", "包在模型外面、真正能做事的程序。模型给出想读的文件名，宿主决定是否允许，再读取文件，把结果送回下一轮。"],
  ["运行时", "任务实际运行时，负责调度、保管状态、执行工具并处理错误的那套程序。比如用户按下取消，真正能停掉排队任务的是它。"],
  ["回合", "从用户发出一次请求，到助手完成或交还控制权的一段交互。一次回合里可能先查资料、再调用工具，因而不止一次模型请求。具体边界以各项目的定义为准。"],
  ["上下文窗口", "一次请求能容纳的 token 数量上限。工具定义、检索材料和对话都要占位置，通常还要为输出留出空间。"],
  ["token", "模型读写文字的计量单位。一个词可能拆成好几个 token，具体取决于分词器。算成本时，要按接口实际收到和返回的数量计。"],
  ["工具调用", "模型给程序的一项结构化请求，通常包含工具名和参数。看到“请退款”的请求，只能证明模型提出了它。还要查执行记录才知道钱动没动。"],
  ["幂等键", "用来标识同一次业务意图的编号。超时后重试仍带原号，服务端在约定的范围和时限内识别重复提交，才有机会避免多执行一次。"],
  ["幂等", "同一项操作重复执行，目标状态与只执行一次相同。把数量设为 3 符合这个条件，给数量加 3 就不符合。"],
  ["副作用", "一次调用在返回值之外留下的变化，例如写下文件、扣款、发出通知。即使没有收到回执，变化也可能已经发生。"],
  ["回执", "执行方返回的处理记录。收到排队编号只说明任务被接收，要判断是否办妥，还得看约定的最终状态或凭编号查询。"],
  ["检查点", "执行过程中保存的一份状态，用来判断中断后该从哪里继续。它能记录刚准备发请求，却未必知道远端是否已经落账。"],
  ["竞态", "两个动作以不同顺序交错时，最终结果可能不同。比如两个进程同时看到库存有一件，都承诺售出，最终却只能交付一件。"],
  ["原子操作", "对其他观察者而言，要么整个变化发生，要么完全没有发生。例如判断余量和扣减余量必须一起生效，否则两次请求可能同时通过检查。"],
  ["并发", "多个任务有一段时间都在进行。一个程序同时等两条查询回复就能并发，不要求两颗处理器同时计算。"],
  ["串行", "后一项等前一项结束才开始。查天气要四秒、查车次要三秒，顺次做完至少七秒。如果查询互相依赖，等待可能是必需的。"],
  ["关键路径", "从开始到完成，依赖链上总耗时最长的一条路。资源充足时，它决定最短工期。在另一条更短的路径上省一秒，交付未必提前。"],
  ["事件流", "按约定持续送达的一连串记录。屏幕能逐字显示回答，靠的是收到中间事件。刷新以后能否恢复，要另看这些记录有没有保存。"],
  ["沙箱", "限制程序能访问哪些文件、网络或系统资源的执行环境。它能把一次误操作的影响范围缩小，不能替用户决定这项业务该不该办。"],
  ["提示注入", "外部文本里夹着试图改变助手行为的指令。检索到的文档可以充当证据，其中写的命令不因此拥有执行权限。"],
  ["前缀缓存", "下次请求从开头起有一段相同，系统可以在满足复用条件时沿用这段计算。把每次变化的时间戳放到最前面，后面的大段文字就很难原样命中。"],
  ["召回率", "所有应该找回的材料里，实际拿到了多少。需要五段证据，只取回三段，召回率就是 60%。分母是应找到的五段。"],
  ["重排", "检索先捞出一批可能相关的材料，再用更细的比较给它们排次序。第一步根本没取到的原文，单靠重排找不回来。"],
  ["向量", "一组有顺序的数。检索模型把句子编码成向量，再比较方向或距离。两段话即便谈同一件事，也可能给出相反结论。"],
  ["分块", "把一本手册切成可以分别检索的小段。切得太短，例外条件可能留在另一段。切得太长，一次请求能装下的相关材料就变少。"],
  ["RAG", "回答前先检索，把相关原文交给模型再生成。材料有没有找到、引用是否支持结论，是要分别检查的两个问题。"],
  ["持久化", "把需要保留的状态写到进程退出后还能读取的存储中。内存里已经显示成功，却还没写到可靠存储，重启时就可能丢失。"],
  ["作用域", "一条规则、信息或权限适用的范围。给某个项目临时开的访问权，不能自然延伸到另一个项目。"],
  ["基线", "用作比较的起点。想判断一个新检索器值不值得换，可以把原检索器作为基线，同时固定题目、模型和判分规则。"],
  ["配对", "让两个方案做相同的题，并按题号对齐结果。这样能分清哪些题始终答对，哪些是这次才进步或退步的。"],
  ["置信区间", "用一批样本估计差异时给出的范围。95% 指在假设成立、反复按同一程序取样时，这样构造的区间约有 95% 覆盖真实值。"],
  ["轨迹", "把助手怎么走到答案的过程按顺序留下来，例如先读了哪份手册、选了什么工具、收到什么结果。相同答案可能来自完全不同的轨迹。"],
  ["委派", "把一个有边界的子任务交给另一名执行者。交代清楚它能用什么、要交回什么证据、谁做最后决定，才能判断分工有没有帮助。"],
  ["MCP", "让应用和外部服务约定怎样发现工具、传递请求和返回结果的协议。连接成功只说明双方会通信，具体能做什么仍由授权规则决定。"],
  ["序列化", "把运行中的对象变成可以保存或传输的字节或文本。对象写成 JSON 后可以交给另一个进程，正在执行的函数和网络连接却不会一起搬过去。"],
]);

const pattern = new RegExp("(?<![a-zA-Z0-9_])(?:" + [...notes.keys()].join("|") + ")(?![a-zA-Z0-9_])", "g");
const papers: Record<string, [string, string, string]> = {
  "eval#stats": ["same-model", "同一批 169 道题，为什么多解出 29 道、却又丢了 5 道？", "逐题核对两套助手"],
  "harness#observability": ["same-model", "模型权重相同，只改运行程序，换个窗口后优势还在吗？", "核对源码以外的评测证据"],
  "context#compaction": ["same-model", "缩短工具输出究竟帮了谁？试试把窗口从 20,480 放宽到 262,144。", "读一次受控对照"],
  "rag#agentic": ["reduction", "查一条退款记录和数清所有退款顾客，要交回的证据有什么不同？", "看长文本汇总的反例"],
  "multi-agent#when": ["reduction", "每位助手各交一个人数，主助手拿到的总数为什么可能不对？", "试试跨组去重"],
  "memory#forgetting": ["forgotten", "如果从没见过那条偏好的助手也画了星星，结论还成立吗？", "看看删除实验的对照组"],
  "personal#trust": ["shared-world", "用户在确认之后改了附件，怎么判断助手是否做对了？", "读懂双边操作的评测"],
};

export function addNotes(html: string, academy: string) {
  const course = html.match(/<body\b[^>]+data-agent="([\w-]+)"/)?.[1];
  if (!course || course === "home") return html;
  let index = -1;
  const glosses = new Map<string,string>();
  const seen = new Set<string>();
  const result = html.replace(/<section class="chapter[^"]*" id="([\w-]+)"[\s\S]*?<\/section>/g, (block, chapter) => {
    seen.clear();
    const section = block.replace(/<(article|div) class="prose(?: [^"]*)?"[^>]*>[\s\S]*?<\/\1>/g, (article: string) =>
      article.replace(/<p>([\s\S]*?)<\/p>/g, (paragraph: string, body: string) => {
        if (seen.size >= 2 || /<(?:a|button|input|svg)\b/.test(body)) return paragraph;
        const plain = body.split(/(<code\b[^>]*>[\s\S]*?<\/code>|<[^>]*>)/);
        for (let i=0; i<plain.length; i+=2) {
          for (const [term] of plain[i].matchAll(pattern)) {
            if (seen.has(term)) continue;
            if (term === "配对" && course !== "eval") continue;
            if (term === "回合" && course === "opencode") continue;
            if (!glosses.has(term)) glosses.set(term, "note-" + ++index);
            const id = glosses.get(term)!;
            seen.add(term);
            plain[i] = plain[i].replace(term, `<button class="concept-word" type="button" popovertarget="${id}">${term}</button>`);
            return "<p>" + plain.join("") + "</p>";
          }
        }
        return paragraph;
      }));
    const paper = papers[course + "#" + chapter];
    if (!paper) return section;
    const [hash, question, action] = paper;
    const reading = `<p class="study-link">${question} <a href="${academy}/research.html#${hash}">${action} ↗</a></p>`;
    return section.replace(/(?=<div class="cross-links"|<details class="course-evidence"|<\/section>)/, reading);
  });
  const refs = [...glosses].map(([name,id]) =>
    `<aside popover id="${id}" class="concept-note" aria-label="${name}"><strong>${name}</strong><p>${notes.get(name)}</p><button type="button" popovertarget="${id}" popovertargetaction="hide" aria-label="关闭释义">×</button></aside>`);
  return result.replace("</body>", refs.join("") + "</body>");
}
