import { systems, threadedCores } from "../src/games/systems";
import { emulatorData } from "../src/games/runtime";
// Keep the emulator's script and WebAssembly permissions scoped to the player.
export function gamePlayer() {
  return new Response(
    `<!doctype html><html><head><meta charset="utf-8">
 <meta name="viewport" content="width=device-width,initial-scale=1">
 <style>html,body{overflow:hidden;overscroll-behavior:none;margin:0;background:black;color:white}#game{width:100vw;height:100vh}
 /* Resize the touch area directly because EmulatorJS reads clientWidth and clientHeight. */
 .ejs_virtualGamepad_parent .ejs_dpad_main {width:90%;height:90%;left:5%;top:10%}
 .ejs_virtualGamepad_button.cs_nes.b_a {top:44px!important}
 /* EmulatorJS keeps the speed controls in the same container as Start/Select. */
 .ejs_virtualGamepad_parent:has(.ejs_virtualGamepad_right .ejs_dpad_main) {
   --pad-offset:calc(50vw - 68px - env(safe-area-inset-right));
 }
 .ejs_virtualGamepad_bottom :is(.b_start,.b_select):is(.cs_nes,.cs_gb,.cs_gba,.cs_snes,.cs_nds) {
   translate:var(--pad-offset,calc(77px - 50vw + env(safe-area-inset-left))) 0;
 }
 </style></head>
 <body><div><div id="game">Loading EmulatorJS…</div></div>
 <script>
 const channel=window===parent && /^#[a-f0-9-]{36}$/.test(location.hash)
   ? new BroadcastChannel(location.hash.slice(1)) : null;
 if(channel){
   channel.onmessage=event=>start(event.data);
   channel.postMessage("ready");
 }else window.addEventListener("message",event=>{
 if(event.origin!==location.origin || event.source!==parent || window.EJS_player)return;
 start(event.data);
 });
 function start({file,core,id,bios}){
 if(window.EJS_player)return;
 if(!(file instanceof File)||!${JSON.stringify([...new Set(systems.map((s) => s.core))])}.includes(core)||!/^[a-f0-9]{40}$/.test(id))return;
 window.EJS_threads=${JSON.stringify(threadedCores)}.includes(core);
 if(window.EJS_threads && !crossOriginIsolated){
   document.body.textContent="This system needs a browser with cross-origin isolation and shared memory.";
   return;
 }
 if(bios instanceof File)window.EJS_biosUrl=URL.createObjectURL(bios);
 window.EJS_player="#game";
 window.EJS_core=core;
 window.EJS_gameUrl=file;
 window.EJS_gameName=id;
 window.EJS_CacheLimit=0;
 // EmulatorJS enables its virtual controller on a touch of the start button.
 const touch=navigator.maxTouchPoints>0 || "ontouchstart" in window || matchMedia("(pointer: coarse)").matches;
 window.EJS_startOnLoaded=!touch;
 // WebKit can expose touch events while reporting zero touch points.
 // The 4.2.3 constructor then skips the menu button its touch settings need.
 if(touch)window.EJS_ready=()=>{
   const emulator=window.EJS_emulator;
   if(emulator.elements.menuToggle)return;
   const menu=document.createElement("button");
   menu.className="ejs_virtualGamepad_open";
   menu.textContent="☰";
   menu.setAttribute("aria-label","Game menu");
   menu.onclick=()=>emulator.menu.toggle();
   emulator.elements.menuToggle=menu;
   emulator.on("start",()=>emulator.elements.parent.append(menu));
 };
 // EmulatorJS probes recording formats even when recording is unavailable.
 if(!window.MediaRecorder){
   window.MediaRecorder={isTypeSupported:()=>false};
   window.EJS_Buttons={screenRecord:false};
 }
 window.EJS_alignStartButton="center";
 window.EJS_pathtodata="${emulatorData}";
 const script=document.createElement("script");
 script.src=window.EJS_pathtodata+"loader.js";
 script.onerror=()=>document.body.textContent="Could not load EmulatorJS. Start this console online once before playing offline.";
 document.body.append(script);
 }
 </script></body></html>`,
    {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Security-Policy":
          "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob: https://cdn.emulatorjs.org; connect-src blob: data: https://cdn.emulatorjs.org; worker-src blob:; style-src 'unsafe-inline' https://cdn.emulatorjs.org; font-src data: https://cdn.emulatorjs.org; img-src data: blob: https://cdn.emulatorjs.org; frame-ancestors 'self'; base-uri 'none'",
        "Cross-Origin-Opener-Policy": "same-origin",
        "Cross-Origin-Embedder-Policy": "credentialless",
        "Referrer-Policy": "no-referrer",
      },
    },
  );
}
