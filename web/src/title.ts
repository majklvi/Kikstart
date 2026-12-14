import art from './generated/title.svg?raw'

// Keep the study and its original layer order intact. Prefix local references
// because the race and title share symbols such as the fir and the sky.
export function mountTitle(button:HTMLElement) {
  const source=art.replace(/(id="|href="#|url\(#)([\w-]+)/g,'$1intro-$2')
  const svg=new DOMParser().parseFromString(source,'image/svg+xml').documentElement
  svg.setAttribute('class','title-scene')
  svg.setAttribute('aria-hidden','true')
  svg.removeAttribute('aria-labelledby')
  const group=(name:string,parts:Element[])=>{
    const layer=document.createElementNS('http://www.w3.org/2000/svg','g')
    layer.classList.add(name)
    parts[0].before(layer)
    layer.append(...parts)
    return layer
  }

  const face=svg.querySelector('path[d^="M18 22L27 21"]')!
  const rider=Array.from(face.parentElement!.children)
  // Boots and trousers below the belt, and the helmet in the hand, stay put.
  group('jacket-breath',rider.slice(11,23))
  group('head-breath',rider.slice(23,28))
  face.setAttribute('d','M18 22L27 21M25 38L30 37')
  face.insertAdjacentHTML('afterend',`<g class="blink" fill="#101c32" stroke="none">
    <ellipse cx="24" cy="25.4" rx="1.85" ry="1.65"/>
  </g><path class="eyelid" d="M21 25.5Q24 27 27 25" fill="none" stroke-width="1.55"/>`)

  const fir=svg.querySelector('#intro-fir')!
  group('title-branches',Array.from(fir.children).slice(2))
  const clouds=svg.querySelector('#intro-cumulus')!
  group('title-clouds',Array.from(clouds.children))
  button.prepend(document.importNode(svg,true))
}
