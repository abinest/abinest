import { common, createLowlight } from "lowlight";

const CLASS_NAME = /^hljs-[\w-]+$/;

export const messageLowlight = createLowlight(common);

export function highlightMessageCode(code: string, language: string): string {
  const name = language.split(/[\s{]/)[0]?.toLowerCase() ?? "";
  try {
    const tree =
      name && messageLowlight.registered(name)
        ? messageLowlight.highlight(name, code)
        : messageLowlight.highlightAuto(code);
    return nodesToHtml(tree.children);
  } catch {
    return "";
  }
}

function nodesToHtml(nodes: unknown): string {
  if (!Array.isArray(nodes)) {
    return "";
  }
  return nodes.map(nodeToHtml).join("");
}

function nodeToHtml(node: unknown): string {
  if (!node || typeof node !== "object" || !("type" in node) || typeof node.type !== "string") {
    return "";
  }
  if (node.type === "text" && "value" in node && typeof node.value === "string") {
    return escapeHtml(node.value);
  }
  if (node.type !== "element") {
    return "";
  }
  const names = classNames(node);
  const classAttr = names.length > 0 ? ` class="${names.join(" ")}"` : "";
  const children = "children" in node ? node.children : undefined;
  return `<span${classAttr}>${nodesToHtml(children)}</span>`;
}

function classNames(node: object): string[] {
  if (!("properties" in node) || !node.properties || typeof node.properties !== "object") {
    return [];
  }
  if (!("className" in node.properties)) {
    return [];
  }
  const className = node.properties.className;
  const raw = Array.isArray(className) ? className : [className];
  return raw.filter((name): name is string => typeof name === "string" && CLASS_NAME.test(name));
}

function escapeHtml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}
