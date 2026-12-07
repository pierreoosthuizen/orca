// Ported from handoffs 1.2.1 (hooks/register.tsx), MIT License, Copyright (c) 2026 Ghost Hat Studio.

const isWrapped = (command: string): boolean => {
  const text = command.trim()
  if (!text.startsWith('(') || !text.endsWith(')')) {
    return false
  }
  let depth = 0
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '(') {
      depth++
    } else if (text[i] === ')') {
      depth--
    }
    if (depth === 0 && i < text.length - 1) {
      return false
    }
  }

  return depth === 0
}

const STICKY = /(^|[;&|(]\s*|\s)(cd|pushd|popd|export|unset|source|alias)(\s|$)|(^|[;&|]\s*)\.\s/

/** A command that would move a shared shell is copied inside a subshell, except for PowerShell. */
export const forShell = (command: string, os?: 'mac' | 'linux' | 'wsl' | 'windows'): string =>
  os === 'windows' || isWrapped(command) || !STICKY.test(command)
    ? command
    : `( ${command.trim()} )`

const DOCUMENT =
  /\.(md|markdown|pdf|png|jpe?g|gif|webp|svg|heic|tiff?|bmp|mp4|mov|m4v|webm|mp3|wav|m4a|aac|flac|ogg|html?|csv|tsv)$/i
const TEXT =
  /\.(txt|log|json|jsonc|toml|ya?ml|ini|cfg|conf|env\.example|xml|tsx?|jsx?|mjs|cjs|py|rb|go|rs|java|kt|swift|c|h|cc|cpp|hpp|cs|php|lua|sql|sh|bash|zsh|fish|ps1|psm1|bat|cmd|vbs|reg|css|scss|vue|svelte|diff|patch)$/i
const BUNDLE =
  /\.(app|bundle|framework|plugin|kext|prefpane|workflow|action|saver|appex|pkg|mpkg|qlgenerator|mdimporter)\/?$/i

/** The path comes from Claude's reply, so Open must never run a program. */
export function openHow(
  path: string,
  kind: 'file' | 'dir' | 'other',
  isLink: boolean
): 'open' | 'text' | 'show' {
  if (isLink || kind === 'other') {
    return 'show'
  }
  if (kind === 'dir') {
    return BUNDLE.test(path) ? 'show' : 'open'
  }
  if (DOCUMENT.test(path)) {
    return 'open'
  }
  if (TEXT.test(path) || /[\\/]\.[^\\/.]+$/.test(path)) {
    return 'text'
  }

  return 'show'
}

/** Orca has no stat here: a trailing separator marks a folder, and folders are only shown. */
export function handoffReviewAction(path: string): 'open' | 'text' | 'show' {
  if (/[\\/]$/.test(path) || BUNDLE.test(path)) {
    return 'show'
  }
  return openHow(path, 'file', false)
}
