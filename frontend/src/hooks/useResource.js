import { useCallback, useEffect, useState } from 'react';
import { get, message } from '../services/api';
export function useResource(path, params) {
  const query = JSON.stringify(params || {});
  const key = path + query;
  const [current, setCurrent] = useState({});
  const [revision, setRevision] = useState(0);
  const reload = useCallback(() => setRevision(value => value + 1), []);
  useEffect(() => {
    if (!path) return;
    let active = true;
    setCurrent(previous => ({ key, loading: true, data: previous.key === key ? previous.data : undefined }));
    get(path, JSON.parse(query)).then(data => {
      if (active) setCurrent({ key, data });
    }).catch(error => {
      if (active) setCurrent({ key, error: message(error) });
    });
    return () => { active = false; };
  }, [path, query, key, revision]);
  return { ...(current.key === key ? current : { loading: Boolean(path) }), reload };
}
export async function listAll(path, params = {}) {
  const items = [];
  for (let page = 1; ; page++) {
    const result = await get(path, { ...params, page, limit: 100 });
    items.push(...result.items);
    if (items.length >= result.total || !result.items.length) return items;
  }
}
export function useCollection(path, params) {
  const query = JSON.stringify(params || {});
  const [state, setState] = useState({ loading: true });
  const [revision, setRevision] = useState(0);
  const reload = useCallback(() => setRevision(value => value + 1), []);
  useEffect(() => {
    let active = true;
    setState(previous => ({ ...previous, loading: true, error: undefined }));
    listAll(path, JSON.parse(query)).then(data => { if (active) setState({ data }); })
      .catch(error => { if (active) setState({ error: message(error) }); });
    return () => { active = false; };
  }, [path, query, revision]);
  return { ...state, reload };
}
