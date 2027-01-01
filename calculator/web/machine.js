import { localWorker } from './ports.js';

const script=localWorker ? URL.createObjectURL(new Blob([localWorker],{type:'text/javascript'})) :
  new URL('./worker.js',import.meta.url);

// All control operations use request IDs. A hung guest can always be discarded.
export class Machine {
  #pending = new Map();
  #id = 0;
  #failure;
  #closed = false;
  #worker = new Worker(script, { type:localWorker?'classic':'module' });
  constructor(onEvent) {
    this.#worker.onmessage = ({data: {id, event, data, result, error}}) => {
      if (event) return onEvent(event, data);
      const job = this.#pending.get(id);
      if (!job) return;
      this.#pending.delete(id);
      clearTimeout(job.timer);
      if (error) job.reject(Error(error));
      else job.resolve(result);
    };
    this.#failure = reason => {
      if (this.#closed) return;
      this.close(reason);
      onEvent('fault', reason);
    };
    this.#worker.onerror = () => this.#failure('Could not run Firebird. Reload or use a current browser.');
  }
  send(op, data) { if (!this.#closed) this.#worker.postMessage({op, data}); }
  async run(op, data, transfer = []) {
    if (this.#closed) throw Error('Calculator stopped.');
    const id = ++this.#id;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (op === 'import') {
          this.send('cancel');
          this.#pending.delete(id);
          reject(Error('Transfer timed out. Try again after the calculator boots.'));
        } else {
          this.#failure('The calculator stopped responding. Restart it to try again.');
        }
      }, op === 'import' ? 300000 : op === 'calculate' ? 10000 : 45000);
      this.#pending.set(id, { resolve, reject, timer });
      this.#worker.postMessage({ id, op, data }, transfer);
    });
  }
  close(reason = 'Calculator stopped.') {
    this.#closed = true;
    this.#worker.terminate();
    for (const {reject, timer} of this.#pending.values()) {
      clearTimeout(timer);
      reject(Error(reason));
    }
    this.#pending.clear();
  }
}
