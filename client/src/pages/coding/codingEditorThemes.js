import { EditorView } from '@codemirror/view';
import { HighlightStyle, syntaxHighlighting, indentUnit } from '@codemirror/language';
import { tags as t } from '@lezer/highlight';

const sharedFontFamily =
  "'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";

const lightEditorUiTheme = EditorView.theme(
  {
    '&': {
      backgroundColor: '#ffffff',
      color: '#171717',
      height: '100%'
    },
    '.cm-scroller': {
      fontFamily: sharedFontFamily,
      lineHeight: '1.65',
      overflow: 'auto'
    },
    '.cm-content': {
      padding: '12px 0',
      caretColor: '#2563eb'
    },
    '.cm-cursor, .cm-dropCursor': {
      borderLeftColor: '#2563eb',
      borderLeftWidth: '2px'
    },
    '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection':
      {
        backgroundColor: 'rgba(37, 99, 235, 0.16)'
      },
    '.cm-panels': {
      backgroundColor: '#f4f4f5',
      color: '#171717',
      borderTop: '1px solid rgba(23, 23, 23, 0.09)'
    },
    '.cm-activeLine': {
      backgroundColor: 'rgba(37, 99, 235, 0.05)'
    },
    '.cm-selectionMatch': {
      backgroundColor: 'rgba(37, 99, 235, 0.14)'
    },
    '.cm-matchingBracket, &.cm-focused .cm-matchingBracket': {
      backgroundColor: 'rgba(37, 99, 235, 0.16)',
      outline: '1px solid rgba(37, 99, 235, 0.35)'
    },
    '.cm-gutters': {
      backgroundColor: '#fafafa',
      color: '#737373',
      borderRight: '1px solid rgba(23, 23, 23, 0.08)',
      minWidth: '46px'
    },
    '.cm-lineNumbers .cm-gutterElement': {
      padding: '0 10px 0 8px'
    },
    '.cm-activeLineGutter': {
      backgroundColor: 'rgba(37, 99, 235, 0.08)',
      color: '#2563eb',
      fontWeight: '600'
    },
    '.cm-foldPlaceholder': {
      backgroundColor: '#eff6ff',
      border: '1px solid rgba(37, 99, 235, 0.28)',
      color: '#1d4ed8'
    }
  },
  { dark: false }
);

const lightHighlightStyle = HighlightStyle.define([
  { tag: [t.keyword, t.modifier, t.operatorKeyword, t.controlKeyword], color: '#1d4ed8', fontWeight: '600' },
  { tag: [t.name, t.deleted, t.character, t.macroName], color: '#0f172a' },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: '#1d4ed8' },
  { tag: [t.propertyName], color: '#0369a1' },
  { tag: [t.color, t.constant(t.name), t.standard(t.name)], color: '#0f766e' },
  { tag: [t.definition(t.name), t.separator], color: '#1e293b' },
  { tag: [t.typeName, t.className, t.changed, t.annotation, t.self, t.namespace], color: '#0f766e', fontWeight: '500' },
  { tag: [t.number, t.bool, t.null, t.atom], color: '#b45309' },
  { tag: [t.operator, t.punctuation, t.paren, t.brace, t.squareBracket], color: '#475569' },
  { tag: [t.comment, t.lineComment, t.blockComment, t.docComment], color: '#64748b', fontStyle: 'italic' },
  { tag: [t.string, t.special(t.string), t.regexp], color: '#047857' },
  { tag: t.invalid, color: '#dc2626', textDecoration: 'underline' }
]);

const darkEditorUiTheme = EditorView.theme(
  {
    '&': {
      backgroundColor: '#141415',
      color: '#ededed',
      height: '100%'
    },
    '.cm-scroller': {
      fontFamily: sharedFontFamily,
      lineHeight: '1.65',
      overflow: 'auto'
    },
    '.cm-content': {
      padding: '12px 0',
      caretColor: '#3b82f6'
    },
    '.cm-cursor, .cm-dropCursor': {
      borderLeftColor: '#3b82f6',
      borderLeftWidth: '2px'
    },
    '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection':
      {
        backgroundColor: 'rgba(59, 130, 246, 0.28)'
      },
    '.cm-panels': {
      backgroundColor: '#19191b',
      color: '#ededed',
      borderTop: '1px solid rgba(237, 237, 237, 0.08)'
    },
    '.cm-activeLine': {
      backgroundColor: 'rgba(59, 130, 246, 0.09)'
    },
    '.cm-selectionMatch': {
      backgroundColor: 'rgba(59, 130, 246, 0.22)'
    },
    '.cm-matchingBracket, &.cm-focused .cm-matchingBracket': {
      backgroundColor: 'rgba(59, 130, 246, 0.24)',
      outline: '1px solid rgba(96, 165, 250, 0.45)'
    },
    '.cm-gutters': {
      backgroundColor: '#0f0f10',
      color: '#85858b',
      borderRight: '1px solid rgba(237, 237, 237, 0.08)',
      minWidth: '46px'
    },
    '.cm-lineNumbers .cm-gutterElement': {
      padding: '0 10px 0 8px'
    },
    '.cm-activeLineGutter': {
      backgroundColor: 'rgba(59, 130, 246, 0.14)',
      color: '#60a5fa',
      fontWeight: '600'
    },
    '.cm-foldPlaceholder': {
      backgroundColor: '#232325',
      border: '1px solid rgba(237, 237, 237, 0.14)',
      color: '#93c5fd'
    }
  },
  { dark: true }
);

const darkHighlightStyle = HighlightStyle.define([
  { tag: [t.keyword, t.modifier, t.operatorKeyword, t.controlKeyword], color: '#93c5fd', fontWeight: '600' },
  { tag: [t.name, t.deleted, t.character, t.macroName], color: '#e6edf3' },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: '#79c0ff' },
  { tag: [t.propertyName], color: '#93c5fd' },
  { tag: [t.color, t.constant(t.name), t.standard(t.name)], color: '#56d4dd' },
  { tag: [t.definition(t.name), t.separator], color: '#f0f6fc' },
  { tag: [t.typeName, t.className, t.changed, t.annotation, t.self, t.namespace], color: '#ffa657' },
  { tag: [t.number, t.bool, t.null, t.atom], color: '#f2cc60' },
  { tag: [t.operator, t.punctuation, t.paren, t.brace, t.squareBracket], color: '#adbac7' },
  { tag: [t.comment, t.lineComment, t.blockComment, t.docComment], color: '#8b949e', fontStyle: 'italic' },
  { tag: [t.string, t.special(t.string), t.regexp], color: '#7ee787' },
  { tag: t.invalid, color: '#f87171', textDecoration: 'underline' }
]);

export const spaceOneLightTheme = [lightEditorUiTheme, syntaxHighlighting(lightHighlightStyle)];
export const spaceOneDarkTheme = [darkEditorUiTheme, syntaxHighlighting(darkHighlightStyle)];

export const createIdeBaseExtensions = ({ wordWrap = false } = {}) => {
  const exts = [indentUnit.of('    ')];
  if (wordWrap) {
    exts.push(EditorView.lineWrapping);
  }
  return exts;
};
