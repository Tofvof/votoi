// Capture every release route using an isolated Chromium profile.
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
const base = process.env.VOTOI_PREVIEW_ORIGIN || 'http://127.0.0.1:3000';
const output = path.resolve(process.argv[2] || '../docs/visual-qa');
const profile = await mkdtemp(path.join(tmpdir(), 'votoi-visual-'));
await mkdir(output, {recursive:true});
const browser = spawn(process.env.CHROMIUM_BINARY || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  ['--headless=new','--no-first-run','--disable-gpu','--disable-extensions','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
try {
  let port;
  for(let i=0; i<100 && !port; i++){await sleep(100);try{port=(await readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0]}catch{/* Browser starting. */}}
  if(!port) throw Error('Browser did not open its debugging port');
  const tabs=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  const socket=new WebSocket(tabs.find(tab=>tab.type==='page').webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject});
  const requests=new Map();let seq=0;
  socket.onmessage=({data})=>{const m=JSON.parse(data);const pending=requests.get(m.id);if(pending){requests.delete(m.id);m.error?pending.reject(Error(m.error.message)):pending.resolve(m.result)}};
  function call(method,params={}){return new Promise((resolve,reject)=>{const id=++seq;requests.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}))})}
  async function inspect(expression){const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);return r.result.value}
  await call('Page.enable');
  if(process.env.VOTOI_JOURNEY_ONLY !== '1') for(const [size,width,height] of [['desktop',1440,960],['tablet',820,1080],['mobile',390,844]]){
    await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
    for(const route of ['/','/dictionary','/vocabulary','/flashcards','/quizzes','/statistics','/achievements','/settings','/login','/register','/calendar','/profile','/forgot-password','/reset-password']){
      await call('Page.navigate',{url:base+route});
      let ready=false;
      for(let i=0;i<60&&!ready;i++){await sleep(100);ready=await inspect("location.pathname === "+JSON.stringify(route)+" && document.readyState==='complete' && Boolean(document.querySelector('main h1'))")}
      if(!ready)throw Error('Missing page heading: '+route+' '+await inspect('document.body.innerText.slice(0,420)'));
      await sleep(260);
      if(await inspect('document.documentElement.scrollWidth > innerWidth + 1'))throw Error('Horizontal overflow: '+size+' '+route);
      const shot=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
      await writeFile(path.join(output,size+'-'+(route.slice(1)||'dashboard')+'.png'),Buffer.from(shot.data,'base64'));
    }
    console.log(size,'14 routes captured');
  }
  if (process.env.VOTOI_TEST_JOURNEY === '1') {
    if(!['http://127.0.0.1:4100','http://127.0.0.1:4101'].includes(base)) throw Error('Use the isolated local integration preview on port 4100 or 4101');
    await call('Emulation.setDeviceMetricsOverride',{width:1440,height:960,deviceScaleFactor:1,mobile:false});
    const email='visual-'+Date.now()+'@example.test', password='Test-'+crypto.randomUUID();
    async function navigate(route) {
      await call('Page.navigate',{url:base+route});
      await until("location.pathname === "+JSON.stringify(route)+" && document.readyState==='complete' && !!document.querySelector('main h1')");
    }
    async function until(expression) {
      for(let i=0;i<100;i++){await sleep(100);if(await inspect(expression))return}
      throw Error('Journey assertion failed: '+expression+'; '+await inspect("location.pathname+' '+document.querySelector('main')?.innerText.slice(-600)"));
    }
    async function form(register) {
      await inspect(`(() => { const inputs=[...document.querySelectorAll('main form input')];
        const values=${JSON.stringify(register?['Học viên QA',email,password]:[email,password])};
        if(inputs.length!==values.length)throw Error('Unexpected account form');
        inputs.forEach((el,i)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,values[i]);el.dispatchEvent(new Event('input',{bubbles:true}))});
        document.querySelector('main form').requestSubmit(); })()`);
      await until("location.pathname==='/' && !!document.querySelector('.studio-hero')");
    }
    await navigate('/register'); await form(true);
    async function studyLanguage() {
      await navigate('/dictionary');
      await until("(() => {const b=document.querySelector('article button[aria-label^=Add]'); if (!b || !document.querySelector('main details form')) return false; b.click(); return true})()");
      await until("!!document.querySelector('article button[aria-label^=Remove]')");
      await navigate('/flashcards');
      const clickText=async (label)=>{const expression=`[...document.querySelectorAll('main button')].find(b=>b.textContent.includes(${JSON.stringify(label)}))`;await until(expression+' !== undefined');await inspect(expression+'.click()')};
      await clickText('Tạo bộ thẻ');
      await until("!!document.querySelector('.review-face')");
      await inspect("document.querySelector('.review-face').click()");await clickText('Đã nhớ');
      await until("document.body.innerText.includes('Hoàn thành buổi ôn')");
      await navigate('/quizzes');
      await until("!!document.querySelector('.quiz-options button')");
      for(let i=0;i<20;i++){
        await inspect("document.querySelector('.quiz-options button').click()");
        const final=await inspect("[...document.querySelectorAll('main button')].some(b=>b.textContent.includes('Nộp bài'))");
        if(final){await clickText('Nộp bài');break;}
        await clickText('Câu tiếp');
      }
      await until("document.body.innerText.includes('Kết quả bài quiz')");
    }
    await studyLanguage();
    await navigate('/statistics');
    await navigate('/settings');
    await navigate('/');
    await inspect("[...document.querySelectorAll('.language-tabs button')].find(b=>b.textContent.includes('Tiếng Trung')).click()");
    await until("document.querySelector('.language-tabs button:last-child').getAttribute('aria-pressed')==='true'");
    await navigate('/dictionary');
    await until("!!document.querySelector('article button')");
    await until("document.querySelector('.language-tabs button:last-child').getAttribute('aria-pressed')==='true'");
    await inspect("document.querySelector('article button').click()");
    await until("document.querySelector('.word-detail h2')?.textContent.length > 0");
    const chineseShot=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
    await writeFile(path.join(output,'mandarin-dictionary.png'),Buffer.from(chineseShot.data,'base64'));
    await studyLanguage();
    await navigate('/settings');
    await inspect("document.querySelector('[aria-label=\"Toggle user profile menu\"]').click()");
    await inspect("[...document.querySelectorAll('header button')].find(b=>b.textContent.includes('Đăng xuất')).click()");
    await until("document.querySelector('header')?.innerText.includes('Khách') || location.pathname === '/login'");
    await navigate('/login'); await form(false);
    await until("document.querySelector('.language-tabs button:last-child').getAttribute('aria-pressed')==='true'");
    console.log('Isolated browser journey passed: registration, dictionary save, deck generation, flashcard review, quiz submission, language switch, logout, login');
  }
  socket.close();
} finally {browser.kill()}
