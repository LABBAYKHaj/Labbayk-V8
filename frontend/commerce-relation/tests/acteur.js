// Remplace uniquement demo.js dans la copie interceptée du test.
export function createDemo() {
  return role => new Proxy({}, {
    get:(_, method) => async (...args) => {
      const request = JSON.stringify([role, method, args],
        (_, x) => typeof x === 'bigint' ? {$nat:String(x)} : x);
      const raw = await window.appelLab(request);
      const response = JSON.parse(raw, (_, x) =>
        x && typeof x === 'object' && Object.hasOwn(x, '$nat') ? BigInt(x.$nat) : x);
      if (response.perdue) throw Error('Réponse perdue après dépôt');
      return response.result;
    }
  });
}
