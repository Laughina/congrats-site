import { ArrowLeft, ArrowRight, Heart } from 'lucide-react';
import { useState } from 'react';
import { OCCASIONS } from '../shared/occasions';
import { editorPath, greetings } from '../shared/greetings';

export default function GreetingSamples({ signedIn }: { signedIn: boolean }) {
  const [index, setIndex] = useState(0);
  const { id, label } = OCCASIONS[index];
  const sample = greetings[id];
  const shift = (step: number) => setIndex((i) => (i + step + OCCASIONS.length) % OCCASIONS.length);

  return (
    <section className="hero shell" aria-label="Примеры поздравлений">
      <div className="hero-intro">
        <p className="eyebrow">Групповые открытки</p>
        <h1>Тёплые слова <em>от всех сразу</em></h1>
        <p className="lede">Соберите пожелания друзей на одной странице. Гости напишут по ссылке без регистрации, а вы выберете, что увидит получатель.</p>
        <div className="actions">
          <a className="btn btn-primary" href={signedIn ? editorPath(id) : `/register?occasion=${id}`}>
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
          <span className="wax" aria-hidden="true"><Heart size={20} fill="currentColor" /></span>
        </div>
        <div className="sample-nav">
          <button type="button" aria-label="Предыдущий повод" onClick={() => shift(-1)}><ArrowLeft size={20} /></button>
          <div>
            <strong>{label}</strong>
            <div className="markers" aria-hidden="true">
              {OCCASIONS.map((item) => <i key={item.id} className={id === item.id ? 'chosen' : ''} />)}
            </div>
          </div>
          <button type="button" aria-label="Следующий повод" onClick={() => shift(1)}><ArrowRight size={20} /></button>
        </div>
      </div>
    </section>
  );
}
