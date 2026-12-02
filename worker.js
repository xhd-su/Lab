// Calcule le coup de l'ordinateur en arrière-plan pour ne pas figer l'interface.
importScripts('engine.js');
onmessage = function (e) {
  const { id, state, level } = e.data;
  postMessage({ id, move: Chess.bestMove(state, level) });
};
