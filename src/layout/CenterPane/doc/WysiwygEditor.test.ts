import { afterEach, expect, it } from "vitest";
import { Crepe } from "@milkdown/crepe";
import { editorViewCtx } from "@milkdown/kit/core";
import { TextSelection } from "@milkdown/kit/prose/state";
import type { EditorView } from "@milkdown/kit/prose/view";
import { crepeFeatureConfigs } from "./WysiwygEditor";

let crepe: Crepe | null = null;
afterEach(async () => {
  await crepe?.destroy();
  crepe = null;
  document.body.innerHTML = "";
});

it("disables Crepe's virtual cursor so only the native caret renders", async () => {
  const configs = crepeFeatureConfigs("", true);
  expect(configs[Crepe.Feature.Cursor]).toEqual({ virtual: false });

  const root = document.body.appendChild(document.createElement("div"));
  crepe = new Crepe({
    root,
    defaultValue: "Hello world",
    features: {
      [Crepe.Feature.CodeMirror]: false,
      [Crepe.Feature.ImageBlock]: false,
      [Crepe.Feature.Latex]: false,
    },
    featureConfigs: {
      [Crepe.Feature.Cursor]: configs[Crepe.Feature.Cursor],
    },
  });
  await crepe.create();

  let view!: EditorView;
  crepe.editor.action((ctx) => {
    view = ctx.get(editorViewCtx);
  });
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 3)));

  expect(view.dom.classList.contains("virtual-cursor-enabled")).toBe(false);
  expect(root.querySelector(".prosemirror-virtual-cursor")).toBeNull();
});
