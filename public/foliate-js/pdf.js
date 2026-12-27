const pdfjsPath = path => new URL(`vendor/pdfjs/${path}`, import.meta.url).toString()

import './vendor/pdfjs/pdf.mjs'
import { searchPage } from './pdf-search.js'
const pdfjsLib = globalThis.pdfjsLib
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsPath('pdf.worker.mjs')

const fetchText = async url => await (await fetch(url)).text()

// https://raw.githubusercontent.com/mozilla/pdf.js/refs/tags/v5.5.207/web/text_layer_builder.css
const textLayerBuilderCSS = await fetchText(pdfjsPath('text_layer_builder.css'))

// https://raw.githubusercontent.com/mozilla/pdf.js/refs/tags/v5.5.207/web/annotation_layer_builder.css
const annotationLayerBuilderCSS = await fetchText(pdfjsPath('annotation_layer_builder.css'))

// Folio: keeps dragging over the gaps between lines from selecting the rest of
// the page. Firefox does not need it. Adapted from pdf.js, see
// https://github.com/mozilla/pdf.js/pull/17923
const fixSelection = (doc, container, endOfContent) => {
    let pointerDown = false
    let timer
    let prevRange
    const reset = () => {
        // the end marker must be last, as CFIs count the elements before the text
        container.append(endOfContent)
        endOfContent.removeAttribute('style')
        container.classList.remove('selecting')
        prevRange = null
    }
    const release = () => {
        pointerDown = false
        reset()
    }
    container.addEventListener('pointerdown', () => {
        pointerDown = true
        container.classList.add('selecting')
    })
    doc.addEventListener('pointerup', release)
    doc.addEventListener('pointercancel', release)
    if (CSS.supports('-moz-user-select', 'none')) return

    doc.addEventListener('selectionchange', () => {
        const selection = doc.getSelection()
        if (!selection.rangeCount || selection.isCollapsed) return
        const range = selection.getRangeAt(0)
        if (!range.intersectsNode(container)) return
        const modifyStart = prevRange
            && (range.compareBoundaryPoints(Range.END_TO_END, prevRange) === 0
                || range.compareBoundaryPoints(Range.START_TO_END, prevRange) === 0)
        let anchor = modifyStart ? range.startContainer : range.endContainer
        if (anchor.nodeType === Node.TEXT_NODE) anchor = anchor.parentNode
        if (anchor !== container && container.contains(anchor) && anchor !== endOfContent) {
            container.classList.add('selecting')
            Object.assign(endOfContent.style, {
                width: container.style.width,
                height: container.style.height,
                userSelect: 'text',
            })
            anchor.parentElement.insertBefore(endOfContent, modifyStart ? anchor : anchor.nextSibling)
        }
        prevRange = range.cloneRange()
        // touch screens change the selection without a pointer being down
        clearTimeout(timer)
        timer = setTimeout(() => pointerDown || reset(), 100)
    })
}

// Folio: the state of each page's document, so that zooming updates its text
// instead of adding it again, and a slow, outdated render is dropped
const pageStates = new WeakMap()

// Folio: iPhones show nothing for canvases above about 16.7 million pixels
const MAX_CANVAS_PIXELS = 16_000_000

const render = (page, doc, zoom) => {
    const state = pageStates.get(doc) ?? { version: 0 }
    pageStates.set(doc, state)
    state.latest = renderVersion(page, doc, zoom, state, ++state.version)
    return state.latest
}

const renderVersion = async (page, doc, zoom, state, version) => {

    const scale = zoom * devicePixelRatio
    doc.documentElement.style.transform = `scale(${1 / devicePixelRatio})`
    doc.documentElement.style.transformOrigin = 'top left'
    doc.documentElement.style.setProperty('--scale-factor', scale)
    const viewport = page.getViewport({ scale })

    // the canvas must be in the `PDFDocument`'s `ownerDocument`
    // (`globalThis.document` by default); that's where the fonts are loaded
    const canvas = document.createElement('canvas')
    const { width, height } = viewport
    const quality = Math.min(1, Math.sqrt(MAX_CANVAS_PIXELS / (width * height)))
    canvas.height = Math.floor(height * quality)
    canvas.width = Math.floor(width * quality)
    const size = { display: 'block', width: `${width}px`, height: `${height}px` }
    Object.assign(canvas.style, size)
    // stretch the old picture until the new one is ready
    const old = doc.querySelector('#canvas canvas')
    if (old) Object.assign(old.style, size)

    const canvasContext = canvas.getContext('2d')
    state.task?.cancel()
    const task = page.render({ canvasContext, viewport: page.getViewport({ scale: scale * quality }) })
    state.task = task
    try {
        await task.promise
    } catch (e) {
        // finished once the render that replaced this one is
        if (version !== state.version) return state.latest
        throw e
    }
    if (version === state.version)
        doc.querySelector('#canvas').replaceChildren(doc.adoptNode(canvas))

    const container = doc.querySelector('.textLayer')
    const isFirst = !state.text
    state.text ??= (async () => {
        const textLayer = new pdfjsLib.TextLayer({
            textContentSource: await page.streamTextContent(),
            container, viewport,
        })
        await textLayer.render()
        return textLayer
    })()
    const textLayer = await state.text
    if (version !== state.version && !isFirst) return
    if (!isFirst) textLayer.update({ viewport })

    // hide "offscreen" canvases appended to docuemnt when rendering text layer
    // https://github.com/mozilla/pdf.js/blob/642b9a5ae67ef642b9a8808fd9efd447e8c350e2/web/pdf_viewer.css#L51-L58
    for (const canvas of document.querySelectorAll('.hiddenCanvasElement'))
        Object.assign(canvas.style, {
            position: 'absolute',
            top: '0',
            left: '0',
            width: '0',
            height: '0',
            display: 'none',
        })

    // fix text selection
    // https://github.com/mozilla/pdf.js/blob/642b9a5ae67ef642b9a8808fd9efd447e8c350e2/web/text_layer_builder.js#L105-L107
    if (isFirst) {
        const endOfContent = doc.createElement('div')
        endOfContent.className = 'endOfContent'
        container.append(endOfContent)
        fixSelection(doc, container, endOfContent)
    }
    if (version !== state.version) return

    const div = doc.querySelector('.annotationLayer')
    div.replaceChildren()
    const linkService = {
        goToDestination: () => {},
        getDestinationHash: dest => JSON.stringify(dest),
        addLinkAttributes: (link, url) => link.href = url,
    }
    await new pdfjsLib.AnnotationLayer({ page, viewport, div, linkService })
        .render({ annotations: await page.getAnnotations() })
}

const pageLayers = `<div id="canvas"></div>
        <div class="textLayer"></div>
        <div class="annotationLayer"></div>`

// Folio: a page with only its text, for searching. The elements are the same as
// the ones `TextLayer` makes, so that CFIs point to the same text in both.
const createTextDocument = items => {
    const doc = new DOMParser().parseFromString(`<!DOCTYPE html><html><body>${pageLayers}`, 'text/html')
    const container = doc.querySelector('.textLayer')
    for (const { str, hasEOL } of items) {
        if (str) {
            const span = doc.createElement('span')
            span.textContent = str
            container.append(span)
        }
        if (hasEOL) container.append(doc.createElement('br'))
    }
    return doc
}

const renderPage = async (page, getImageBlob) => {
    const viewport = page.getViewport({ scale: 1 })
    if (getImageBlob) {
        const canvas = document.createElement('canvas')
        canvas.height = viewport.height
        canvas.width = viewport.width
        const canvasContext = canvas.getContext('2d')
        await page.render({ canvasContext, viewport }).promise
        return new Promise(resolve => canvas.toBlob(resolve))
    }
    const src = URL.createObjectURL(new Blob([`
        <!DOCTYPE html>
        <html lang="en">
        <meta charset="utf-8">
        <meta name="viewport" content="width=${viewport.width}, height=${viewport.height}">
        <style>
        html, body {
            margin: 0;
            padding: 0;
        }
        /*
        https://github.com/mozilla/pdf.js/commit/bd05b255fabfc313b194bfe9a17ccded4d90fb5a
        */
        :root {
          --user-unit: 1;
          --total-scale-factor: calc(var(--scale-factor) * var(--user-unit));
          --scale-round-x: 1px;
          --scale-round-y: 1px;
        }
        ${textLayerBuilderCSS}
        ${annotationLayerBuilderCSS}
        </style>
        ${pageLayers}
    `], { type: 'text/html' }))
    const onZoom = ({ doc, scale }) => render(page, doc, scale)
    return { src, onZoom }
}

const makeTOCItem = item => ({
    label: item.title,
    href: JSON.stringify(item.dest),
    subitems: item.items.length ? item.items.map(makeTOCItem) : null,
})

export const makePDF = async file => {
    const transport = new pdfjsLib.PDFDataRangeTransport(file.size, [])
    transport.requestDataRange = (begin, end) => {
        file.slice(begin, end).arrayBuffer().then(chunk => {
            transport.onDataRange(begin, chunk)
        })
    }
    const pdf = await pdfjsLib.getDocument({
        range: transport,
        cMapUrl: pdfjsPath('cmaps/'),
        standardFontDataUrl: pdfjsPath('standard_fonts/'),
        isEvalSupported: false,
    }).promise

    const book = { rendition: { layout: 'pre-paginated' } }

    const { metadata, info } = await pdf.getMetadata() ?? {}
    // TODO: for better results, parse `metadata.getRaw()`
    book.metadata = {
        title: metadata?.get('dc:title') ?? info?.Title,
        author: metadata?.get('dc:creator') ?? info?.Author,
        contributor: metadata?.get('dc:contributor'),
        description: metadata?.get('dc:description') ?? info?.Subject,
        language: metadata?.get('dc:language'),
        publisher: metadata?.get('dc:publisher'),
        subject: metadata?.get('dc:subject'),
        identifier: metadata?.get('dc:identifier'),
        source: metadata?.get('dc:source'),
        rights: metadata?.get('dc:rights'),
    }

    const outline = await pdf.getOutline()
    book.toc = outline?.map(makeTOCItem)

    const cache = new Map()
    // Folio: reading the text is the slow part of a search, so it is kept
    const texts = new Map()
    let lastPause = 0
    const getText = async i => {
        if (!texts.has(i)) {
            const { items } = await (await pdf.getPage(i + 1)).getTextContent()
            texts.set(i, items.map(({ str, hasEOL }) => ({ str, hasEOL })))
        }
        return texts.get(i)
    }
    book.sections = Array.from({ length: pdf.numPages }).map((_, i) => ({
        id: i,
        load: async () => {
            const cached = cache.get(i)
            if (cached) return cached
            const url = await renderPage(await pdf.getPage(i + 1))
            cache.set(i, url)
            return url
        },
        createDocument: async () => {
            const items = await getText(i)
            // let the browser draw and react during a long search
            if (performance.now() - lastPause > 30) {
                await new Promise(resolve => setTimeout(resolve))
                lastPause = performance.now()
            }
            if (items.some(({ str }) => str.trim())) book.hasText = true
            return createTextDocument(items)
        },
        size: 1000,
    }))
    // Folio: false until a search finds a page with text, as scans have none
    book.hasText = false
    book.searchMatcher = searchPage
    book.isExternal = uri => /^\w+:/i.test(uri)
    book.resolveHref = async href => {
        const parsed = JSON.parse(href)
        const dest = typeof parsed === 'string'
            ? await pdf.getDestination(parsed) : parsed
        const index = await pdf.getPageIndex(dest[0])
        return { index }
    }
    book.splitTOCHref = async href => {
        const parsed = JSON.parse(href)
        const dest = typeof parsed === 'string'
            ? await pdf.getDestination(parsed) : parsed
        const index = await pdf.getPageIndex(dest[0])
        return [index, null]
    }
    book.getTOCFragment = doc => doc.documentElement
    book.getCover = async () => renderPage(await pdf.getPage(1), true)
    book.destroy = () => pdf.destroy()
    return book
}
