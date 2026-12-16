import { ArrowLeft, ArrowRight, Heart, Snowflake } from 'lucide-react';
import { useState } from 'react';
import { OCCASIONS } from '../shared/occasions';
import { editorPath, greetings } from '../shared/greetings';

const samples = [...OCCASIONS].sort((a, b) => Number(b.id === 'newyear') - Number(a.id === 'newyear'));

export default function GreetingSamples() {
  const [index, setIndex] = useState(0);
  const { id, label } = samples[index];
  const sample = greetings[id];
  const shift = (step: number) => setIndex((i) => (i + step + samples.length) % samples.length);

  return (
    <section className="hero shell" aria-label="Примеры поздравлений">
      <div className="hero-intro">
        <p className="eyebrow"><Snowflake size={18} aria-hidden="true" /> Групповые открытки</p>
        <h1>Тёплые слова <em>от всех сразу</em></h1>
        <p className="lede">Создайте открытку без регистрации и отправьте ссылку друзьям. Вы сами решите, какие пожелания увидит получатель.</p>
        <div className="actions">
          <a className="btn btn-primary" href={editorPath(id)}>
            Создать страницу <ArrowRight size={18} aria-hidden="true" />
          </a>
          <a href="#how" className="guide-link">Как это работает</a>
        </div>
      </div>
      <div className="examples">
        <div className="stationery" data-theme={id}>
          <div className="postcard" aria-live="polite" aria-atomic="true">
            <div className="stationery-copy" key={id}>
              <span aria-hidden="true">✦</span>
              <h2>{sample.title}</h2>
              <p>{sample.text}</p>
            </div>
          </div>
          <span className="wax" aria-hidden="true">{id === 'newyear' ? <Snowflake size={20} /> : <Heart size={20} fill="currentColor" />}</span>
        </div>
        <div className="sample-nav">
          <button type="button" aria-label="Предыдущий повод" onClick={() => shift(-1)}><ArrowLeft size={20} /></button>
          <div>
            <strong>{label}</strong>
            <div className="markers" aria-hidden="true">
              {samples.map((item) => <i key={item.id} className={id === item.id ? 'chosen' : ''} />)}
            </div>
          </div>
          <button type="button" aria-label="Следующий повод" onClick={() => shift(1)}><ArrowRight size={20} /></button>
        </div>
      </div>
    </section>
  );
}
