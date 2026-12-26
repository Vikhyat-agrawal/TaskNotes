import { useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { api, list, restoreSession, signIn, signOut } from './api';

function Action({ children, onPress, disabled, secondary }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
    style={[styles.button, secondary && styles.secondary, disabled && styles.disabled]}>
    <Text style={[styles.buttonText, secondary && styles.secondaryText]}>{children}</Text>
  </Pressable>;
}

function Entry({ label, ...props }) {
  return <View style={styles.field}>
    <Text style={styles.label}>{label}</Text>
    <TextInput accessibilityLabel={label} style={[styles.input, props.multiline && styles.multiline]} {...props}/>
  </View>;
}

function ErrorText({ error }) {
  return error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null;
}

function Login({ onLogin }) {
  const [signup, setSignup] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit() {
    setBusy(true);
    setError('');
    try {
      const fields = { email, password, ...(signup && { name }) };
      onLogin(await signIn(signup ? 'signup' : 'login', fields));
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }
  return <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
    <Text style={styles.heading}>TaskNote</Text>
    <Text style={styles.label}>{signup ? 'Create your account' : 'Sign in to your notebook'}</Text>
    {signup && <Entry label="Name" value={name} onChangeText={setName} maxLength={120}/>}
    <Entry label="Email" autoCapitalize="none" autoComplete="email" keyboardType="email-address" value={email} onChangeText={setEmail}/>
    <Entry label="Password" secureTextEntry autoComplete={signup ? 'new-password' : 'current-password'} value={password} onChangeText={setPassword}/>
    <ErrorText error={error}/>
    <Action disabled={busy || !email.trim() || password.length < 8 || (signup && !name.trim())} onPress={submit}>
      {busy ? 'Please wait' : signup ? 'Create account' : 'Sign in'}
    </Action>
    <Action secondary disabled={busy} onPress={() => { setSignup(!signup); setError(''); }}>
      {signup ? 'Back to sign in' : 'Create an account'}
    </Action>
  </ScrollView>;
}

function Notebook({ user, onExit }) {
  const [categories, setCategories] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [notes, setNotes] = useState([]);
  const [category, setCategory] = useState(null);
  const [task, setTask] = useState(null);
  const [archived, setArchived] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function load() {
    if (task) setNotes(await api('/tasks/' + task._id + '/notes'));
    else if (category) setTasks(await list('/tasks?categoryId=' + category._id + '&sort=position'));
    else setCategories(await list('/categories?completed=' + archived));
  }

  async function run(operation) {
    setBusy(true);
    setError('');
    try {
      await operation();
    } catch (failure) {
      if (failure.status === 401) onExit();
      else setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => { run(load); }, [category, task, archived]);

  async function add() {
    const value = draft.trim();
    if (!value) return;
    const path = task ? '/tasks/' + task._id + '/notes' : category ? '/tasks' : '/categories';
    const data = task ? { content: value } : category ? { categoryId: category._id, title: value } : { name: value };
    await api(path, 'POST', data);
    setDraft('');
    await load();
  }

  const title = task?.title || category?.name || 'Your notebook';
  return <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled"
    refreshControl={<RefreshControl refreshing={busy} onRefresh={() => run(load)}/>}>
    <View style={styles.row}>
      {category ? <Action secondary disabled={busy} onPress={() => {
        setDraft('');
        if (task) { setTask(null); setNotes([]); }
        else { setCategory(null); setTasks([]); }
      }}>{task ? 'Back to tasks' : 'Back to categories'}</Action> : <>
        <Text style={styles.label}>{user.name}</Text>
        <Action secondary disabled={busy} onPress={() => run(async () => { await signOut(); onExit(); })}>Sign out</Action>
      </>}
    </View>
    <Text style={styles.heading}>{title}</Text>
    <ErrorText error={error}/>
    {!category && <Action secondary disabled={busy} onPress={() => {
      setDraft('');
      setCategories([]);
      setArchived(!archived);
    }}>{archived ? 'Show active categories' : 'Show archived categories'}</Action>}
    {task ? <>
      {!!task.description && <Text style={styles.body}>{task.description}</Text>}
      <Text style={styles.label}>Notes</Text>
      {notes.map(note => <View key={note._id} style={styles.card}>
        {!!note.title && <Text style={styles.label}>{note.title}</Text>}
        <Text style={styles.body}>{note.content}</Text>
      </View>)}
    </> : category ? tasks.map(item => <View key={item._id} style={[styles.card, styles.row]}>
      <Pressable accessibilityRole="checkbox" accessibilityLabel={'Complete ' + item.title}
        accessibilityState={{ checked: item.status === 'completed', disabled: busy }} disabled={busy}
        style={styles.checkbox} onPress={() => run(async () => {
          const status = item.status === 'completed' ? 'todo' : 'completed';
          await api('/tasks/' + item._id + '/status', 'PATCH', { status });
          setTasks(current => current.map(value => value._id === item._id ? { ...value, status } : value));
        })}>
        <Text style={styles.label}>{item.status === 'completed' ? '✓' : '○'}</Text>
      </Pressable>
      <Pressable style={styles.flex} disabled={busy} accessibilityRole="button"
        onPress={() => { setDraft(''); setTask(item); }}>
        <Text style={styles.label}>{item.title}</Text>
        <Text style={styles.body}>{item.priority} priority</Text>
      </Pressable>
    </View>) : categories.map(item => <Pressable key={item._id} style={styles.card} disabled={busy}
      accessibilityRole="button" onPress={() => { setDraft(''); setCategory(item); }}>
      <Text style={styles.label}>{item.name}</Text>
      {!!item.description && <Text style={styles.body}>{item.description}</Text>}
      <Text style={styles.body}>{item.taskCount} {item.taskCount === 1 ? 'task' : 'tasks'}</Text>
    </Pressable>)}
    {!busy && !(task ? notes.length : category ? tasks.length : categories.length) &&
      <Text style={styles.body}>{task ? 'No notes yet.' : category ? 'No tasks yet.' : 'No categories here yet.'}</Text>}
    {(!archived || task) && <>
      <Entry label={task ? 'New note' : category ? 'New task' : 'New category'} value={draft}
        onChangeText={setDraft} editable={!busy} multiline={!!task} maxLength={task ? 50000 : 120}/>
      <Action disabled={busy || !draft.trim()} onPress={() => run(add)}>
        {task ? 'Add note' : category ? 'Add task' : 'Add category'}
      </Action>
    </>}
  </ScrollView>;
}

export default function App() {
  const [user, setUser] = useState(undefined);
  const [error, setError] = useState('');
  function open() {
    setError('');
    restoreSession().then(setUser).catch(failure => setError(failure.message));
  }
  useEffect(open, []);
  return <SafeAreaProvider><SafeAreaView style={styles.screen}>
    {user === undefined ? <View style={styles.page}>
      <Text style={styles.heading}>TaskNote</Text>
      {error ? <><ErrorText error={error}/><Action onPress={open}>Retry</Action></> :
        <Text style={styles.body}>Opening your notebook…</Text>}
    </View> : user ? <Notebook user={user} onExit={() => setUser(null)}/> : <Login onLogin={setUser}/>}
  </SafeAreaView></SafeAreaProvider>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f8f7ff' },
  page: { padding: 22, gap: 14 },
  heading: { fontSize: 32, fontWeight: '800', color: '#201742' },
  label: { fontSize: 16, fontWeight: '600', color: '#201742' },
  body: { fontSize: 15, color: '#554d6b' },
  error: { fontSize: 15, color: '#9a233d' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  flex: { flex: 1 },
  field: { gap: 6 },
  input: { minHeight: 48, padding: 12, borderWidth: 1, borderColor: '#c8bfdc', borderRadius: 12, backgroundColor: '#fff', color: '#201742' },
  multiline: { minHeight: 96, textAlignVertical: 'top' },
  button: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, borderRadius: 12, backgroundColor: '#5945be' },
  secondary: { backgroundColor: '#eae4ff' },
  disabled: { opacity: 0.55 },
  buttonText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  secondaryText: { color: '#392585' },
  card: { backgroundColor: '#fff', padding: 14, gap: 5, borderRadius: 14, borderWidth: 1, borderColor: '#e6dff3' },
  checkbox: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
