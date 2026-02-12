// ===== Router & Config =====
const sections = { login: 'route-login', home:'route-home', game:'route-game', results:'route-results' };
// ชุดคำศัพท์สำหรับเด็ก ป.2
const wordSets = {
  animals: ['cat','dog','bat','ant','pig','rat','cow','hen','fox','bee','lion','fish','duck','bird','bear'],
  fruits: ['apple','pear','lime','kiwi','plum','berry','corn','nut','bean','yam','grape','melon','lemon'],
  numbers: ['one','two','six','ten','nine','four','five','zero','cat','dog'] // ผสมสัตว์นิดหน่อยให้ไม่เบื่อ
};

function goto(hash){ location.hash = hash; renderRoute(); }
function renderRoute(){
  const hash = location.hash || '#/login';
  const isLogged = !!currentUser();
  if(!isLogged && hash !== '#/login'){ location.hash = '#/login'; return; }
  const h = location.hash || '#/login';
  Object.values(sections).forEach(id=>document.getElementById(id).classList.add('hidden'));
  document.getElementById('topbar').classList.toggle('hidden', h==="#/login");
  
  if(h==="#/login") document.getElementById(sections.login).classList.remove('hidden');
  if(h==="#/home"){ document.getElementById(sections.home).classList.remove('hidden'); refreshHome(); }
  if(h==="#/game"){ document.getElementById(sections.game).classList.remove('hidden'); layoutCanvas(); loadProfileToGame(); }
  if(h==="#/results"){ document.getElementById(sections.results).classList.remove('hidden'); renderStudents(); renderResults(); }
}
document.querySelectorAll('[data-goto]').forEach(b=>b.addEventListener('click',()=>goto(b.dataset.goto)));

// ===== Storage =====
const STUDENT_KEY='kidskys_students_v1';
const RESULTS_KEY='kidskys_results_v1';
function loadStudents(){ try{return JSON.parse(localStorage.getItem(STUDENT_KEY)||'[]')}catch(e){return []} }
function saveStudents(list){ localStorage.setItem(STUDENT_KEY, JSON.stringify(list)); }
function loadResults(){ try{return JSON.parse(localStorage.getItem(RESULTS_KEY)||'[]')}catch(e){return []} }
function saveResults(list){ localStorage.setItem(RESULTS_KEY, JSON.stringify(list)); }
function currentUser(){ try{ return JSON.parse(localStorage.getItem('kidskys_current')||'null'); }catch(e){ return null; } }
function setCurrentUser(u){ localStorage.setItem('kidskys_current', JSON.stringify(u)); }

// ===== Login =====
const elFirst = document.getElementById('inFirst');
const elLast = document.getElementById('inLast');
const elClass = document.getElementById('inClass');
const elNo = document.getElementById('inNo');
const tblStudentsLogin = document.getElementById('tblStudentsLogin');

function renderStudentsLogin(){ 
  tblStudentsLogin.innerHTML=''; 
  loadStudents().slice(-5).reverse().forEach(s=>{
    const tr=document.createElement('tr'); 
    tr.innerHTML = `<td>${s.first} ${s.last}</td><td>${s.className}</td><td>${s.no}</td>`; 
    tblStudentsLogin.appendChild(tr);
  }); 
}

document.getElementById('btnLogin').addEventListener('click', ()=>{
  const first=(elFirst.value||'').trim(); const last=(elLast.value||'').trim(); 
  const className=(elClass.value||'').trim(); const no=(elNo.value||'').trim();
  if(!first || !className || !no){ alert('หนูๆ จ๋า กรอกชื่อ ชั้น เลขที่ ให้ครบก่อนนะจ๊ะ 🦁'); return; }
  
  const profile={ first, last, className, no, time:new Date().toLocaleTimeString('th-TH') };
  const list=loadStudents(); list.push(profile); saveStudents(list); setCurrentUser(profile);
  elFirst.value=elLast.value=elClass.value=elNo.value='';
  goto('#/home');
});
document.getElementById('btnLogout').addEventListener('click', ()=>{ localStorage.removeItem('kidskys_current'); goto('#/login'); });
document.getElementById('btnExportStudentsLogin').addEventListener('click', ()=>exportXLSX(loadStudents(), 'รายชื่อนักเรียน'));
document.getElementById('btnClearStudentsLogin').addEventListener('click', ()=>{ if(confirm('คุณครูแน่ใจนะว่าจะลบรายชื่อ?')){ saveStudents([]); renderStudentsLogin(); }});

// ===== Home =====
function refreshHome(){
  const u=currentUser(); if(!u) return;
  document.getElementById('who').textContent = `${u.first} ${u.last} (ป.${u.className} เลขที่ ${u.no})`;
  const tbl=document.getElementById('tblLatest'); tbl.innerHTML='';
  loadResults().slice(-5).reverse().forEach(r=>{
    const tr=document.createElement('tr');
    tr.innerHTML = `<td>${r.time}</td><td style="color:${r.pass?'green':'red'}">${r.score}</td><td>${r.pass?'⭐⭐⭐':'⭐'}</td>`;
    tbl.appendChild(tr);
  });
}
document.getElementById('btnExportResultsHome').addEventListener('click', ()=>exportXLSX(loadResults(), 'ผลคะแนน'));
document.getElementById('btnClearResultsHome').addEventListener('click', ()=>{ if(confirm('ลบผลทั้งหมด?')){ saveResults([]); refreshHome(); }});

// ===== Game Logic (Easy for Kids) =====
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
// Elements
const els = {
  mode: document.getElementById('mode'),
  diff: document.getElementById('difficulty'),
  wordSet: document.getElementById('wordSet'),
  inputFS: document.getElementById('wordInputFS'),
  wrapInput: document.getElementById('wrapWordInput'),
  time: document.getElementById('statTime'),
  score: document.getElementById('statScore'),
  miss: document.getElementById('statMiss'),
  acc: document.getElementById('statAcc')
};

// Keyboard Visual
const keyEls = {}; 
const kbdRows = [['`','1','2','3','4','5','6','7','8','9','0','-','='],['Q','W','E','R','T','Y','U','I','O','P','[',']'],['A','S','D','F','G','H','J','K','L',';','\''],['Z','X','C','V','B','N','M',',','.','/']];
const kbdContainer = document.getElementById('kbd');
kbdContainer.innerHTML = '';
kbdRows.flat().forEach(k=>{ 
  const d=document.createElement('div'); d.className='key'; d.textContent=k; 
  kbdContainer.appendChild(d); keyEls[k.toLowerCase()] = d; 
});

// Game State
let state = { running:false, paused:false, over:false, timeLeft:60, score:0, miss:0, total:0, objs:[], spawnTimer:0, currentTarget:'' };
let lastTime=0;

function layoutCanvas(){ canvas.width=innerWidth; canvas.height=innerHeight; draw(); }
window.addEventListener('resize', layoutCanvas);

function loadProfileToGame(){
  resetGame();
}

function resetGame(){
  state = { running:false, paused:false, over:false, timeLeft:60, score:0, miss:0, total:0, objs:[], spawnTimer:0, currentTarget:'' };
  els.inputFS.value='';
  updateStats();
  // Mode UI
  const isWords = els.mode.value==='words';
  els.wrapInput.style.display = isWords ? 'block' : 'none';
  if(isWords) els.inputFS.focus();
  draw();
}

function startGame(){ if(state.over) resetGame(); state.running=true; state.paused=false; lastTime=performance.now(); loop(); }
function pauseGame(){ state.paused = !state.paused; if(!state.paused){ lastTime=performance.now(); loop(); } }

function pickWord(){ const list = wordSets[els.wordSet.value] || wordSets.animals; return list[Math.floor(Math.random()*list.length)]; }

function spawn(dt){
  const isWords = els.mode.value==='words';
  // Adjust speed for kids: Easy=slower
  const diff = els.diff.value;
  const interval = isWords ? (diff==='easy'? 2500 : 1800) : (diff==='easy'? 1500 : 1000);
  const fallSpeed = diff==='easy'? 30 : diff==='hard'? 80 : 50;

  state.spawnTimer += dt;
  if(state.spawnTimer > interval){
    state.spawnTimer = 0;
    const x = 50 + Math.random()*(canvas.width-100);
    // Colors for bubbles
    const colors = ['#FFCDD2','#F8BBD0','#E1BEE7','#C5CAE9','#BBDEFB','#B2DFDB','#DCEDC8','#FFF9C4','#FFE0B2'];
    const color = colors[Math.floor(Math.random()*colors.length)];
    
    if(isWords){
      // Only spawn if no target or in 'letters' mode (but logic here simplifies to 1 word at a time for focus?)
      // For kids, multiple words might be confusing, let's allow multiple but slow
      const word = pickWord();
      state.objs.push({ type:'word', text:word, x, y:-40, speed:fallSpeed, color, r:45 });
    } else {
      const char = String.fromCharCode(65+Math.floor(Math.random()*26)); // A-Z
      state.objs.push({ type:'char', text:char, x, y:-40, speed:fallSpeed, color, r:30 });
    }
  }
}

function update(dt){
  if(!state.running || state.paused) return;
  state.timeLeft -= dt/1000;
  if(state.timeLeft <= 0){ state.timeLeft=0; gameOver(); return; }
  
  spawn(dt);
  
  // Move
  state.objs.forEach(o => o.y += o.speed*(dt/1000));
  
  // Check miss
  for(let i=state.objs.length-1; i>=0; i--){
    if(state.objs[i].y > canvas.height + 50){
      state.miss++; state.total++;
      state.objs.splice(i, 1);
    }
  }
  updateStats();
}

function drawBackground(){
  // Sky
  const grd = ctx.createLinearGradient(0,0,0,canvas.height);
  grd.addColorStop(0, '#81D4FA'); grd.addColorStop(1, '#E0F7FA');
  ctx.fillStyle = grd; ctx.fillRect(0,0,canvas.width,canvas.height);
  
  // Sun
  ctx.fillStyle = '#FFF176'; ctx.beginPath(); ctx.arc(canvas.width-80, 80, 50, 0, Math.PI*2); ctx.fill();
  
  // Grass
  ctx.fillStyle = '#AED581'; ctx.fillRect(0, canvas.height-60, canvas.width, 60);
  ctx.fillStyle = '#8BC34A'; ctx.fillRect(0, canvas.height-30, canvas.width, 30);
}

function draw(){
  ctx.clearRect(0,0,canvas.width,canvas.height);
  drawBackground();
  
  ctx.textAlign='center'; ctx.textBaseline='middle';
  
  // Objects
  state.objs.forEach(o => {
    // Draw Bubble/Fruit
    ctx.shadowBlur = 10; ctx.shadowColor = 'rgba(0,0,0,0.1)';
    ctx.fillStyle = o.color;
    ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, Math.PI*2); ctx.fill();
    ctx.shadowBlur = 0;
    
    // Text
    ctx.fillStyle = '#4E342E';
    ctx.font = o.type==='word' ? 'bold 28px Mali' : 'bold 36px Mali';
    ctx.fillText(o.text, o.x, o.y);
  });
  
  // Game Over Overlay
  if(state.over){
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillRect(0,0,canvas.width,canvas.height);
    const pass = state.score >= parseInt(document.getElementById('minScoreHome').value||10);
    ctx.fillStyle = pass ? '#2E7D32' : '#C62828';
    ctx.font = 'bold 60px Mali';
    ctx.fillText(pass ? '🎉 เก่งมากจ้ะ!' : '✌️ พยายามใหม่นะ', canvas.width/2, canvas.height/2 - 50);
    ctx.font = '30px Prompt';
    ctx.fillStyle = '#555';
    ctx.fillText(`หนูทำคะแนนได้: ${state.score}`, canvas.width/2, canvas.height/2 + 20);
    ctx.fillText(pass ? 'ผ่านเกณฑ์แล้ว สุดยอด!' : 'ยังไม่ผ่าน ฝึกบ่อยๆ นะ', canvas.width/2, canvas.height/2 + 60);
  }
}

function gameOver(){
  state.running=false; state.over=true; draw();
  // Save result
  const u = currentUser();
  const minScore = parseInt(document.getElementById('minScoreHome').value||10);
  const pass = state.score >= minScore;
  const rec = {
    time: new Date().toLocaleTimeString('th-TH'),
    name: u ? `${u.first} (${u.className})` : 'Guest',
    mode: els.mode.value,
    score: state.score,
    miss: state.miss,
    acc: state.total===0 ? 100 : Math.round((state.score/state.total)*100),
    pass: pass
  };
  const list = loadResults(); list.push(rec); saveResults(list);
}

function loop(now){
  if(!state.running && !state.over) return;
  const dt = now - lastTime; lastTime=now;
  update(dt); draw();
  if(state.running) requestAnimationFrame(loop);
}

function updateStats(){
  els.time.textContent = Math.ceil(state.timeLeft);
  els.score.textContent = state.score;
  els.miss.textContent = state.miss;
  els.acc.textContent = (state.total===0 ? 100 : Math.round((state.score/state.total)*100)) + '%';
}

// Input Handling
window.addEventListener('keydown', e => {
  if(!state.running) return;
  const key = e.key;
  
  // Visual Keyboard
  const k = keyEls[key.toLowerCase()];
  if(k){ k.classList.add('hit'); setTimeout(()=>k.classList.remove('hit'), 150); }
  
  if(els.mode.value === 'letters'){
     // Letter Mode
     const target = key.toUpperCase();
     const idx = state.objs.findIndex(o => o.text === target);
     if(idx !== -1){
       state.score++; state.total++;
       // Sound effect (optional visual feedback)
       state.objs.splice(idx,1);
     } else {
       // Only penalize if it's a letter (a-z) to avoid penalizing Shift/Ctrl
       if(key.length===1 && /[a-zA-Z]/.test(key)) { state.miss++; state.total++; }
     }
     updateStats();
  }
});

// Word Mode Input
els.inputFS.addEventListener('keydown', e => {
  if(e.key === 'Enter'){
    const val = els.inputFS.value.trim().toLowerCase();
    const idx = state.objs.findIndex(o => o.text.toLowerCase() === val);
    
    if(idx !== -1){
      state.score++; state.total++;
      state.objs.splice(idx,1);
    } else {
      if(val.length > 0) { state.miss++; state.total++; }
    }
    els.inputFS.value = '';
    updateStats();
  }
});

// Controls
document.getElementById('btnStart').addEventListener('click', startGame);
document.getElementById('btnPause').addEventListener('click', pauseGame);
document.getElementById('btnReset').addEventListener('click', resetGame);
document.getElementById('btnBackHome').addEventListener('click', ()=>goto('#/home'));
[els.mode, els.diff, els.wordSet].forEach(el => el.addEventListener('change', resetGame));

// Utils
function exportXLSX(data, filename){
  if(!data.length){ alert('ไม่มีข้อมูลจ้ะ'); return; }
  const ws=XLSX.utils.json_to_sheet(data); const wb=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Sheet1");
  XLSX.writeFile(wb, filename+'.xlsx');
}

// Results Page
function renderStudents(){
  const tb = document.getElementById('tblStudents'); tb.innerHTML='';
  loadStudents().forEach(s => {
    const tr=document.createElement('tr'); tr.innerHTML=`<td>${s.first} ${s.last}</td><td>${s.className}</td><td>${s.no}</td>`; tb.appendChild(tr);
  });
}
function renderResults(){
  const tb = document.getElementById('tblResults'); tb.innerHTML='';
  loadResults().forEach(r => {
    const tr=document.createElement('tr'); 
    tr.innerHTML=`<td>${r.time}</td><td>${r.name}</td><td>${r.score}</td><td>${r.acc}%</td><td>${r.pass?'✅':'❌'}</td>`; 
    tb.appendChild(tr);
  });
}
// Clear functions
document.getElementById('btnClearStudents').addEventListener('click', ()=>{ if(confirm('ลบหมดเลยนะ?')){ saveStudents([]); renderStudents(); }});
document.getElementById('btnClearResults').addEventListener('click', ()=>{ if(confirm('ลบหมดเลยนะ?')){ saveResults([]); renderResults(); }});

// Init
renderStudentsLogin();
renderRoute();
window.addEventListener('hashchange', renderRoute);