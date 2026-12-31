import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { Archive, Search } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import CategoryGrid from '../components/category/CategoryGrid';
import Header from '../components/layout/Header';
import NotebookAssignments from '../components/projects/NotebookAssignments';
import CategoryCard from '../components/category/CategoryCard';
import CategoryForm from '../components/category/CategoryForm';
import { Empty, Result } from '../components/common/ui';
import { get, message, write } from '../services/api';
import { dateInput } from '../utils/constants';
import { filterTasks, orderTasks } from '../utils/notebook';

export default function Home() {
  const { user } = useAuth();
  const [categoryOrder, setCategoryOrder] = useState(() => user.categoryOrder ?? []);
  const [savingCategoryOrder, setSavingCategoryOrder] = useState(false);
  const [notebook, setNotebook] = useState({ loading: true });
  const [revision, setRevision] = useState(0);
  const [creating, setCreating] = useState(false);
  const [archived, setArchived] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('pending');
  const query = useDeferredValue(search.trim().toLowerCase());
  const today = dateInput(new Date());
  const cards = useMemo(() => {
    if (!notebook.data) return [];
    const { categories, tasks } = notebook.data;
    const categoryRanks = new Map(categoryOrder.map((id, index) => [id, index]));
    const byCategory = new Map();
    for (const task of tasks) {
      if (!byCategory.has(task.categoryId)) byCategory.set(task.categoryId, []);
      byCategory.get(task.categoryId).push(task);
    }
    return categories.filter(category => archived || !category.archived)
      .sort((a, b) => (categoryRanks.get(a._id) ?? Infinity) - (categoryRanks.get(b._id) ?? Infinity) || a.name.localeCompare(b.name))
      .map(category => {
        const allTasks = orderTasks(byCategory.get(category._id) || [], category.taskOrder);
        const categoryMatches = category.name.toLowerCase().includes(query) || category.description?.toLowerCase().includes(query);
        const visibleTasks = filterTasks(allTasks, { filter: archived ? 'completed' : filter, query, categoryMatches, today });
        return { category, allTasks, visibleTasks, show: archived ? (visibleTasks.length > 0 || (category.archived && categoryMatches)) : (!query || categoryMatches || visibleTasks.length > 0) && (['all', 'pending'].includes(filter) || visibleTasks.length > 0) };
      }).filter(item => item.show);
  }, [notebook.data, categoryOrder, archived, filter, query, today]);

  async function reorderCategories(categoryIds) {
    if (savingCategoryOrder) return;
    setSavingCategoryOrder(true);
    setCategoryOrder(categoryIds);
    try {
      await write('patch', '/categories/order', { categoryIds });
      return true;
    } catch (error) {
      setCategoryOrder(categoryOrder);
      toast.error(message(error));
      return false;
    } finally {
      setSavingCategoryOrder(false);
    }
  }

  useEffect(() => {
    let active = true;
    get('/notebook')
      .then(data => { if (active) setNotebook({ data }); })
      .catch(error => { if (active) setNotebook({ error: message(error) }); });
    return () => { active = false; };
  }, [revision]);

  const replaceCategory = category => setNotebook(previous => {
    const categories = previous.data.categories.filter(item => item._id !== category._id);
    return { data: { ...previous.data, categories: [...categories, category] } };
  });
  const actions = {
    async saveCategory(id, fields) {
      replaceCategory(await write(id ? 'patch' : 'post', id ? '/categories/' + id : '/categories', fields));
    },
    async deleteCategory(id) {
      await write('delete', '/categories/' + id);
      setNotebook(previous => ({ data: { ...previous.data, categories: previous.data.categories.filter(item => item._id !== id) } }));
    },
    async archive(id, completed) {
      replaceCategory(await write('patch', '/categories/' + id + '/completion', { completed }));
    },
    async order(id, taskIds) {
      replaceCategory(await write('patch', '/categories/' + id + '/task-order', { taskIds }));
    },
    async addTask(categoryId, fields) {
      const temporaryId = 'saving-' + window.crypto.randomUUID();
      const pending = { ...fields, title: fields.title.trim(), _id: temporaryId, categoryId,
        status: 'todo', position: 0, noteCount: 0, pendingSave: true };
      setNotebook(previous => ({ data: { ...previous.data, tasks: [...previous.data.tasks, pending] } }));
      try {
        const task = await write('post', '/tasks', { ...fields, categoryId });
        setNotebook(previous => ({ data: { ...previous.data, tasks: previous.data.tasks.map(item => item._id === temporaryId ? task : item) } }));
      } catch (error) {
        setNotebook(previous => ({ data: { ...previous.data, tasks: previous.data.tasks.filter(item => item._id !== temporaryId) } }));
        throw error;
      }
    },
    async updateTask(id, fields) {
      const original = notebook.data.tasks.find(task => task._id === id);
      if (fields.status && original?.statusSaving) return;
      if (fields.status) {
        setNotebook(previous => ({ data: { ...previous.data, tasks: previous.data.tasks.map(task =>
          task._id === id ? { ...task, status: fields.status, statusSaving: true } : task) } }));
      }
      try {
        const saved = await write('patch', '/tasks/' + id, fields);
        const updates = Object.fromEntries(Object.keys(fields).map(key => [key, saved[key]]));
        setNotebook(previous => ({ data: { ...previous.data, tasks: previous.data.tasks.map(task =>
          task._id === id ? { ...task, ...updates, updatedAt: saved.updatedAt, ...(fields.status && { statusSaving: false }) } : task) } }));
      } catch (error) {
        if (fields.status && original) {
          setNotebook(previous => ({ data: { ...previous.data, tasks: previous.data.tasks.map(task =>
            task._id === id ? { ...task, status: original.status, statusSaving: false } : task) } }));
        }
        throw error;
      }
    },
    changeNoteCount(id, delta) {
      setNotebook(previous => ({ data: { ...previous.data, tasks: previous.data.tasks.map(task =>
        task._id === id ? { ...task, noteCount: Math.max(0, (task.noteCount ?? 0) + delta) } : task) } }));
    },
    async deleteTask(id) {
      await write('delete', '/tasks/' + id);
      setNotebook(previous => ({ data: { ...previous.data, tasks: previous.data.tasks.filter(item => item._id !== id) } }));
    }
  };

  return <main id="notebook" className="notebook">
    <Header onAdd={() => { if (notebook.data) setCreating(true); }} canAdd={Boolean(notebook.data)}/>
    <section className="toolbar" aria-label="Find tasks and categories">
      <label className="search-box"><Search size={19}/><input type="search" aria-label="Search tasks and categories" placeholder="Search tasks or categories" value={search} onChange={event => setSearch(event.target.value)}/></label>
      {!archived && <select aria-label="Filter tasks" value={filter} onChange={event => setFilter(event.target.value)}>
        <option value="all">All tasks</option><option value="pending">Pending</option><option value="completed">Completed</option><option value="overdue">Overdue</option>
      </select>}
      <button className="archive-toggle" type="button" aria-pressed={archived} onClick={() => { setArchived(!archived); setFilter(archived ? 'pending' : 'all'); }}><Archive size={17}/> {archived ? 'Back to active' : 'Completed categories'}</button>
    </section>
    <Result resource={{ ...notebook, reload: () => { setNotebook({ loading: true }); setRevision(value => value + 1); } }}>{() => {
      if (!cards.length) return <Empty text={query || !['all', 'pending'].includes(filter) ? 'Nothing matches this view.' : archived ? 'No completed tasks yet.' : 'Your notebook is empty. Add a category to get started!'}/>;
      const unfiltered = !archived && !query && ['all', 'pending'].includes(filter);
      return <CategoryGrid accountId={user.id} cards={cards} enabled={unfiltered} saving={savingCategoryOrder} onReorder={reorderCategories}
        renderCard={({ category, allTasks, visibleTasks }, dragHandle) => <CategoryCard category={category} allTasks={allTasks} visibleTasks={visibleTasks}
          history={archived} canDrag={unfiltered} actions={actions} dragHandle={dragHandle}/>}/>;
    }}</Result>
    <NotebookAssignments query={query} filter={archived ? 'completed' : filter} today={today}/>
    {creating && <CategoryForm onClose={() => setCreating(false)} onSave={async fields => { await actions.saveCategory(null, fields); setArchived(false); setSearch(''); setFilter('pending'); }}/>}
  </main>;
}
