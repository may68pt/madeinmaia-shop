// MiM Sound Studio — processing worker (keeps the page smooth while audio is crunched).
import { Rnnoise } from './vendor/rnnoise.js';
import { stageA, stageB } from './dsp.js';

let rnnoise = null, A = null;

onmessage = async (e) => {
  const m = e.data;
  try {
    if (m.type === 'analyze') {
      rnnoise ??= await Rnnoise.load();
      A = null;
      A = stageA(m.samples, rnnoise, (p) => postMessage({ type: 'progress', p }));
      postMessage({ type: 'analyzed' });
    } else if (m.type === 'render') {
      if (!A) return;
      const { out, stats } = stageB(A, m.params);
      postMessage({ type: 'rendered', id: m.id, out, stats }, [out.buffer]);
    }
  } catch (err) {
    postMessage({ type: 'error', message: String(err && err.message || err) });
  }
};
