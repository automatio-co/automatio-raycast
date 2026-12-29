// Stands in for @raycast/api, which only Raycast itself provides: components become plain
// elements with the same name and props, so a test can read the screen and press an action.
import { createElement, createContext, useContext } from "react";

const part = (name) => {
  const Part = ({ children, actions, metadata, target, ...props }) =>
    createElement(name, { ...props, hasTarget: target !== undefined, target }, metadata, children, actions);
  return Part;
};
const named = (name, parts) => Object.assign(part(name), Object.fromEntries(parts.map((p) => [p, part(`${name}.${p}`)])));

export const List = named("List", ["Item", "EmptyView", "Section"]);
export const Detail = named("Detail", []);
Detail.Metadata = named("Metadata", ["Label", "Link", "Separator"]);
Detail.Metadata.TagList = named("TagList", ["Item"]);
export const Form = named("Form", ["TextArea", "TextField", "Description"]);
export const Action = named("Action", ["SubmitForm", "Push", "OpenInBrowser", "CopyToClipboard", "Paste"]);
Action.Style = {};
export const ActionPanel = named("ActionPanel", ["Section"]);

const names = new Proxy({}, { get: (_, name) => String(name) });
export const Icon = names;
export const Color = names;
export const Keyboard = { Shortcut: { Common: names } };
export const LaunchType = names;

const host = globalThis.raycastHost;
const Navigation = createContext(null);
export const useNavigation = () => useContext(Navigation) ?? { push: (view) => host.pushed.push(view), pop() {} };
export class Toast {
  static Style = { Animated: "ANIMATED", Success: "SUCCESS", Failure: "FAILURE" };
  constructor(options) { Object.assign(this, options); }
  async show() {}
  async hide() { this.hidden = true; }
}
export const showToast = async (options, ...rest) => {
  const toast = new Toast(typeof options === "string" ? { style: options, title: rest[0], message: rest[1] } : options);
  host.toasts.push(toast);
  return toast;
};
export const getPreferenceValues = () => ({ apiKey: host.apiKey });
export const openExtensionPreferences = async () => { host.preferencesOpened = true; };
export const Clipboard = { readText: async () => host.clipboard, copy: async () => {} };
export const environment = { launchType: "userInitiated", isDevelopment: false, supportPath: "/tmp", commandMode: "view", entryPointType: "command", canAccess: () => true };
export const LocalStorage = { getItem: async () => undefined, setItem: async () => {}, removeItem: async () => {} };
export class Cache { get() {} set() {} has() { return false; } remove() {} clear() {} subscribe() { return () => {}; } }
export const AI = {};
export const OAuth = { PKCEClient: class {}, RedirectMethod: {} };
export const captureException = () => {};
export const launchCommand = async () => {};
export const open = async () => {};
export const MenuBarExtra = named("MenuBarExtra", ["Item"]);
