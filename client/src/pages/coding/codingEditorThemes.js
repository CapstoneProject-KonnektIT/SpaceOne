import { EditorView } from '@codemirror/view';
import { HighlightStyle, syntaxHighlighting, indentUnit } from '@codemirror/language';
import { tags as t } from '@lezer/highlight';

const sharedFontFamily =
  "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";

const lightEditorUiTheme = EditorView.theme(
  {
    '&': {
      backgroundColor: '#ffffff',
      color: '#0f172a',
      height: '100%'
    },
    '.cm-scroller': {
      fontFamily: sharedFontFamily,
      lineHeight: '1.65',
      overflow: 'auto'
    },
    '.cm-content': {
      padding: '12px 0',
      caretColor: '#4f46e5'
    },
    '.cm-cursor, .cm-dropCursor': {
      borderLeftColor: '#4f46e5',
      borderLeftWidth: '2px'
    },
    '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection':
      {
        backgroundColor: 'rgba(79, 70, 229, 0.16)'
      },
    '.cm-panels': {
      backgroundColor: '#f8fafc',
      color: '#0f172a',
      borderTop: '1px solid #e2e8f0'
    },
    '.cm-activeLine': {
      backgroundColor: 'rgba(79, 70, 229, 0.055)'
    },
    '.cm-selectionMatch': {
      backgroundColor: 'rgba(79, 70, 229, 0.14)'
    },
    '.cm-matchingBracket, &.cm-focused .cm-matchingBracket': {
      backgroundColor: 'rgba(79, 70, 229, 0.16)',
      outline: '1px solid rgba(79, 70, 229, 0.35)'
    },
    '.cm-gutters': {
      backgroundColor: '#f8fafc',
      color: '#94a3b8',
      borderRight: '1px solid #e2e8f0',
      minWidth: '46px'
    },
    '.cm-lineNumbers .cm-gutterElement': {
      padding: '0 10px 0 8px'
    },
    '.cm-activeLineGutter': {
      backgroundColor: 'rgba(79, 70, 229, 0.08)',
      color: '#4f46e5',
      fontWeight: '600'
    },
    '.cm-foldPlaceholder': {
      backgroundColor: '#eef2ff',
      border: '1px solid #c7d2fe',
      color: '#4338ca'
    }
  },
  { dark: false }
);

const lightHighlightStyle = HighlightStyle.define([
  { tag: [t.keyword, t.modifier, t.operatorKeyword, t.controlKeyword], color: '#4338ca', fontWeight: '600' },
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
      backgroundColor: '#0f141c',
      color: '#e6edf3',
      height: '100%'
    },
    '.cm-scroller': {
      fontFamily: sharedFontFamily,
      lineHeight: '1.65',
      overflow: 'auto'
    },
    '.cm-content': {
      padding: '12px 0',
      caretColor: '#818cf8'
    },
    '.cm-cursor, .cm-dropCursor': {
      borderLeftColor: '#818cf8',
      borderLeftWidth: '2px'
    },
    '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection':
      {
        backgroundColor: 'rgba(99, 102, 241, 0.28)'
      },
    '.cm-panels': {
      backgroundColor: '#161b22',
      color: '#e6edf3',
      borderTop: '1px solid #30363d'
    },
    '.cm-activeLine': {
      backgroundColor: 'rgba(99, 102, 241, 0.09)'
    },
    '.cm-selectionMatch': {
      backgroundColor: 'rgba(99, 102, 241, 0.22)'
    },
    '.cm-matchingBracket, &.cm-focused .cm-matchingBracket': {
      backgroundColor: 'rgba(99, 102, 241, 0.26)',
      outline: '1px solid rgba(129, 140, 248, 0.5)'
    },
    '.cm-gutters': {
      backgroundColor: '#0d1117',
      color: '#6e7681',
      borderRight: '1px solid #262c36',
      minWidth: '46px'
    },
    '.cm-lineNumbers .cm-gutterElement': {
      padding: '0 10px 0 8px'
    },
    '.cm-activeLineGutter': {
      backgroundColor: 'rgba(99, 102, 241, 0.14)',
      color: '#a5b4fc',
      fontWeight: '600'
    },
    '.cm-foldPlaceholder': {
      backgroundColor: '#1e2433',
      border: '1px solid #394158',
      color: '#a5b4fc'
    }
  },
  { dark: true }
);

const darkHighlightStyle = HighlightStyle.define([
  { tag: [t.keyword, t.modifier, t.operatorKeyword, t.controlKeyword], color: '#a5b4fc', fontWeight: '600' },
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
