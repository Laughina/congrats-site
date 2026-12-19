import { useEffect, useRef, useState } from 'react';

// Небольшая оригинальная мелодия. Звук запускается только по нажатию гостя.
function playPhrase(ctx: AudioContext) {
  const notes = [76,79,83,81,79,74,71,0,72,76,79,83,81,76,74,0,71,74,78,79,83,86,81,0,79,76,74,71,72,69,67,0];
  const start = ctx.currentTime + 0.04;
  function bell(pitch:number, time:number, volume:number) {
    const wave=ctx.createOscillator();
    const gain=ctx.createGain();
    wave.frequency.value=440*2**((pitch-69)/12);
    gain.gain.setValueAtTime(0,time);
    gain.gain.linearRampToValueAtTime(volume,time+.025);
    gain.gain.exponentialRampToValueAtTime(.0001,time+1.9);
    wave.connect(gain).connect(ctx.destination);
    wave.start(time);
    wave.stop(time+2);
  }
  notes.forEach((pitch,i)=>{
    const time=start+i*.375;
    if (pitch) bell(pitch,time,.08);
    if(i%4===0)bell([48,55,45,53,43,47,48,55][i/4],time,.055);
  });
}

export default function Celebration({date,gallery}:{date:string|null;gallery:string[]}) {
  const [seconds,setSeconds]=useState<number|null>(null);
  const [playing,setPlaying]=useState(false);
  const [failed,setFailed]=useState(false);
  const [index,setIndex]=useState(0);
  const dialog=useRef<HTMLDialogElement>(null);
  const audio=useRef<AudioContext|null>(null);
  const timer=useRef<number|undefined>(undefined);
  function stop(){
    window.clearInterval(timer.current);
    void audio.current?.close();
    audio.current=null;
  }
  useEffect(()=>stop,[]);
  useEffect(()=>{
    if(!date)return;
    const update=()=>setSeconds(Math.max(0,Math.ceil((Date.parse(date)-Date.now())/1000)));
    update();
    const interval=window.setInterval(update,1000);
    return ()=>window.clearInterval(interval);
  },[date]);
  async function toggle(){
    if(playing){stop();setPlaying(false);return}
    try{
      const ctx=new AudioContext();
      audio.current=ctx;
      await ctx.resume();
      if(audio.current!==ctx)return;
      playPhrase(ctx);
      timer.current=window.setInterval(()=>playPhrase(ctx),12000);
      setPlaying(true);
    }catch{stop();setFailed(true)}
  }
  return <section className="celebration">
    <div className="inline">
      {seconds!==null && <strong role="timer">{seconds===0?'Событие наступило!':
        `До события · ${Math.floor(seconds/86400)} дн. ${[3600,60,1].map((n,i)=>String(Math.floor(seconds/n)%(i?60:24)).padStart(2,'0')).join(':')}`}</strong>}
      {failed?<span role="alert">Звук недоступен в этом браузере</span>:
        <button className="btn btn-ghost" type="button" aria-pressed={playing} onClick={toggle}>{playing?'Ⅱ Выключить музыку':'♫ Включить музыку'}</button>}
    </div>
    {!!gallery.length && <>
      <h2 className="serif">Воспоминания</h2>
      <div className="album">{gallery.map((url,i)=><button type="button" key={url} onClick={()=>{setIndex(i);dialog.current?.showModal()}}>
        <img loading="lazy" src={url} alt={`Фотография ${i+1}`}/></button>)}</div>
      <dialog ref={dialog} className="album-view" aria-label="Воспоминания">
        <img src={gallery[index]} alt={`Фотография ${index+1}`}/>
        <div className="inline">
          {gallery.length>1 && <button className="btn" aria-label="Предыдущая фотография" onClick={()=>setIndex((index+gallery.length-1)%gallery.length)}>←</button>}
          <span>{index+1} / {gallery.length}</span>
          {gallery.length>1 && <button className="btn" aria-label="Следующая фотография" onClick={()=>setIndex((index+1)%gallery.length)}>→</button>}
          <button className="btn btn-ghost" onClick={()=>dialog.current?.close()}>Закрыть</button>
        </div>
      </dialog>
    </>}
  </section>;
}
