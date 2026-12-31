import { useEffect, useState } from 'react';
import { get, message, write } from '../../services/api';
import { filterTasks, orderTasks } from '../../utils/notebook';
import { Result } from '../common/ui';
import CategoryCard from '../category/CategoryCard';

export default function NotebookAssignments({ query, filter, today }) {
  const [resource, setResource] = useState({ loading: true });
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    let checking = false;
    async function refresh() {
      if (document.hidden || checking) return;
      checking = true;
      try {
        const data = await get('/notebook/assignments');
        if (active) setResource({ data });
      } catch (error) {
        if (active) setResource(previous => ({
          ...previous, loading: false,
          error: [401, 403].includes(error.response?.status) || !previous.data ? message(error) : undefined
        }));
      } finally {
        checking = false;
      }
    }
    refresh();
    const timer = window.setInterval(refresh, 10000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [revision]);

  const projects = resource.data?.map(project => ({
    ...project,
    categories: project.categories.map(category => ({
      ...category,
      visibleTasks: filterTasks(orderTasks(category.tasks, category.taskOrder), {
        filter, query, today,
        categoryMatches: project.name.toLowerCase().includes(query) || category.name.toLowerCase().includes(query)
      })
    })).filter(category => category.visibleTasks.length)
  })).filter(project => project.categories.length);

  if (!projects?.length && !resource.loading && !resource.error) return null;
  return <section className="notebook-assignments" aria-labelledby="notebook-assignments-title">
    <h2 id="notebook-assignments-title">Assigned project tasks</h2>
    <Result resource={{ ...resource, data: projects, reload: () => setRevision(value => value + 1) }}>
      {items => <div className="project-cards">{items.flatMap(project => project.categories.map(category => {
        const path = '/projects/' + project._id;
        return <CategoryCard key={project._id + ':' + category._id} category={category}
          projectTitle={project.name} allTasks={category.tasks} visibleTasks={category.visibleTasks}
          actions={{}} canDrag={false} project={{
            path,
            async onSubmitAssignment(taskId) {
              const { task } = await write('post', path + '/tasks/' + taskId + '/submit?compact=1');
              setRevision(value => value + 1);
              setResource(previous => ({ ...previous, data: previous.data.map(item =>
                item._id !== project._id ? item : { ...item, categories: item.categories.map(group =>
                  group._id !== category._id ? group : { ...group, tasks: group.tasks.map(entry => entry._id === taskId ? task : entry) }) }) }));
            }
          }}/>;
      }))}</div>}
    </Result>
  </section>;
}
