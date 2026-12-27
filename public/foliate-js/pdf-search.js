// Folio: searches the text of a PDF page. PDFs store separate lines, so this
// also finds phrases that go on to the next line and words split by a hyphen.

const CONTEXT_LENGTH = 50

// scripts without spaces between words, where a line can end inside a phrase
const unspaced = /[\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u

// ignores case, accents and the kind of quotes and dashes
const fold = char => char.toLowerCase().normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[‘’‛′]/g, '\'')
    .replace(/[“”‟″]/g, '"')
    .replace(/[‐‑‒–—−]/g, '-')

const makePattern = query => {
    const chars = Array.from(Array.from(query.trim(), fold).join('').replace(/\s+/g, ' '))
    let pattern = ''
    for (const [i, char] of chars.entries()) {
        const prev = chars[i - 1]
        if (char === ' ') {
            pattern += '\\s+'
            continue
        }
        if (prev === '-') pattern += '(?:\\s*\\n\\s*)?'
        else if (prev && prev !== ' ') pattern += unspaced.test(prev) && unspaced.test(char)
            ? '\\n?' : '(?:[-\\u00ad]\\s*\\n\\s*|\\u00ad)?'
        pattern += char.replace(/[\^$\\.*+?()[\]{}|/]/g, '\\$&')
    }
    return pattern && new RegExp(pattern, 'gu')
}

const tidy = (str, hyphen = '') => str
    .replace(/(\p{L})[-\u00ad]\s*\n\s*(?=\p{Ll})/gu, `$1${hyphen}`)
    .replace(/\n/g, (_, i) => unspaced.test(str[i - 1] ?? '') && unspaced.test(str[i + 1] ?? '') ? '' : ' ')
    .replace(/\s+/g, ' ')

export const searchPage = function* (doc, query) {
    const pattern = makePattern(query)
    if (!pattern) return

    // `text` is what the page says and `folded` is what gets searched. `sources`
    // has the place in `text` of each character in `folded`.
    let text = ''
    let folded = ''
    const sources = []
    const nodes = []
    for (const element of doc.querySelector('.textLayer').children) {
        const node = element.firstChild
        const str = element.localName === 'br' ? '\n' : node?.nodeValue ?? ''
        if (node) nodes.push({ node, start: text.length })
        let position = text.length
        for (const char of str) {
            const result = fold(char)
            folded += result
            for (let i = 0; i < result.length; i++) sources.push({ start: position, end: position + char.length })
            position += char.length
        }
        text += str
    }

    // matches come in order, so the search for nodes can go on from the last one
    let nodeIndex = 0
    for (const match of folded.matchAll(pattern)) {
        const { start } = sources[match.index]
        const { end } = sources[match.index + match[0].length - 1]
        while (nodes[nodeIndex + 1]?.start <= start) nodeIndex++
        let endIndex = nodeIndex
        while (nodes[endIndex + 1]?.start < end) endIndex++
        const range = doc.createRange()
        range.setStart(nodes[nodeIndex].node, start - nodes[nodeIndex].start)
        range.setEnd(nodes[endIndex].node, end - nodes[endIndex].start)

        const pre = tidy(text.slice(Math.max(0, start - CONTEXT_LENGTH), start)).trimStart()
        const post = tidy(text.slice(end, end + CONTEXT_LENGTH)).trimEnd()
        yield {
            range,
            excerpt: {
                pre: (start > CONTEXT_LENGTH ? '…' : '') + pre,
                match: tidy(text.slice(start, end), fold(query).includes('-') ? '-' : ''),
                post: post + (end + CONTEXT_LENGTH < text.length ? '…' : ''),
            },
        }
    }
}
