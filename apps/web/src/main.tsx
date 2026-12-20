import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Home } from './Home.js';
import { TrailPage } from './Trail.js';
import { ChapterPage } from './Chapter.js';
import './styles.css';

// Rotas por hash: #/, #/trilha/:id, #/capitulo/:id?trilha=:id
const useHash = () => {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const on = () => setHash(location.hash);
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return hash.replace(/^#/, '') || '/';
};

const App = () => {
  const path = useHash();
  const [route, query] = path.split('?');
  const params = new URLSearchParams(query);
  const [, page, id] = route!.split('/');
  return (
    <>
      <header className="top">
        <a href="#/" className="brand">
          Onboarded
        </a>
      </header>
      <main>
        {page === 'trilha' && id ? (
          <TrailPage key={id} id={id} />
        ) : page === 'capitulo' && id ? (
          <ChapterPage key={id} id={id} trailId={params.get('trilha')} />
        ) : (
          <Home />
        )}
      </main>
    </>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
