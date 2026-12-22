const { chromium } = require('playwright');
(async()=>{
 const b=await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
 const p=await b.newPage({viewport:{width:1600,height:720},deviceScaleFactor:1.5});
 await p.goto('file://'+__dirname+'/scene.html'); await p.evaluate(()=>document.fonts.ready); await p.waitForTimeout(500);
 const fps=30, n=20*fps;
 for(let i=0;i<n;i++){ await p.evaluate(t=>render(t), i/fps); await p.screenshot({path:`frames/${String(i).padStart(4,'0')}.png`}); }
 await b.close();
})();
