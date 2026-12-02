'use strict';

/**
 * TaskFlow frontend: vanilla JavaScript, no framework and no build step.
 *
 * It only calls the existing REST API. The JWT is kept in memory (the `state` object below)
 * and is never written to localStorage/sessionStorage, so reloading the page logs you out.
 * All user-supplied text is rendered with textContent (never innerHTML) to avoid XSS.
 */
(() => {
  const STATUS_LABELS = { todo: 'To do', in_progress: 'In progress', done: 'Done' };
  const HEALTH_REFRESH_MS = 15000;
  const LIST_LIMIT = 100; // the API's maximum page size

  const state = {
    token: null,
    user: null,
    logoutTimer: null,
    selectedProject: null,
  };

  const $ = (id) => document.getElementById(id);

  // ---------------------------------------------------------------------------
  // API helpers
  // ---------------------------------------------------------------------------

  class ApiError extends Error {
    constructor(status, payload) {
      super((payload && payload.message) || `Request failed with status ${status}`);
      this.status = status;
      this.details = (payload && payload.details) || [];
    }
  }

  async function api(path, { method = 'GET', body } = {}) {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (state.token) headers.Authorization = `Bearer ${state.token}`;

    const res = await fetch(path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });

    // 204 No Content has no body; other responses are JSON.
    const text = await res.text();
    let data = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = null;
      }
    }

    if (!res.ok) throw new ApiError(res.status, data && data.error);
    return data;
  }

  /** Turn an error into a readable sentence, including field-level validation details. */
  function describeError(err) {
    if (!(err instanceof ApiError)) return `Could not reach the server (${err.message}).`;
    const details = err.details.map((d) => `${d.field}: ${d.message}`);
    return details.length ? `${err.message}: ${details.join('; ')}` : err.message;
  }

  function showMessage(element, text, type = 'error') {
    element.textContent = text;
    element.className = text ? `message ${type}` : 'message';
  }

  function handleError(messageElement, err) {
    // A 401 while logged in means the token expired or the user is gone.
    if (err instanceof ApiError && err.status === 401 && state.token) {
      logout('Your session has expired. Please log in again.');
      return;
    }
    showMessage(messageElement, describeError(err));
  }

  /** Collect form fields, dropping empty values so the API applies its own defaults/validation. */
  function formToObject(form) {
    const data = {};
    for (const [key, value] of new FormData(form)) {
      if (value !== '') data[key] = value;
    }
    return data;
  }

  function createElement(tag, text, className) {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    if (className) element.className = className;
    return element;
  }

  function emptyItem(text) {
    return createElement('li', text, 'muted empty');
  }

  function countLabel(pagination, noun) {
    const shown = Math.min(pagination.total, pagination.limit);
    const base = `${pagination.total} ${noun}${pagination.total === 1 ? '' : 's'}`;
    return pagination.total > shown ? `${base} (showing first ${shown})` : base;
  }

  // ---------------------------------------------------------------------------
  // Health status
  // ---------------------------------------------------------------------------

  async function updateHealthBadge(element, path, label) {
    try {
      const res = await fetch(path, { cache: 'no-store' });
      const data = await res.json();
      const text = res.ok ? 'OK' : (data.status || `HTTP ${res.status}`);
      element.textContent = `${label}: ${text}`;
      element.className = `badge ${res.ok ? 'badge-ok' : 'badge-fail'}`;
    } catch {
      element.textContent = `${label}: unreachable`;
      element.className = 'badge badge-fail';
    }
  }

  async function checkHealth() {
    await Promise.all([
      updateHealthBadge($('health-live'), '/health', 'Liveness'),
      updateHealthBadge($('health-ready'), '/ready', 'Readiness'),
    ]);
    $('health-checked').textContent = `checked ${new Date().toLocaleTimeString()}`;
  }

  // ---------------------------------------------------------------------------
  // Session
  // ---------------------------------------------------------------------------

  function renderSession() {
    const loggedIn = Boolean(state.token);
    $('auth-forms').hidden = loggedIn;
    $('session').hidden = !loggedIn;
    $('projects-section').hidden = !loggedIn;
    $('tasks-section').hidden = !loggedIn || !state.selectedProject;
    $('logged-out-hint').hidden = loggedIn;
    $('session-user').textContent = loggedIn ? `${state.user.name} (${state.user.email})` : '';
  }

  function startSession({ token, user, expiresIn }) {
    state.token = token;
    state.user = user;
    // Mirror the token's 1-hour expiry so the UI logs out at the same moment.
    state.logoutTimer = setTimeout(
      () => logout('Your session expired after 1 hour. Please log in again.'),
      expiresIn * 1000,
    );
    showMessage($('auth-message'), '');
    renderSession();
    loadProjects();
  }

  function logout(reason) {
    clearTimeout(state.logoutTimer);
    state.token = null;
    state.user = null;
    state.logoutTimer = null;
    state.selectedProject = null;
    $('project-list').replaceChildren();
    $('task-list').replaceChildren();
    showMessage($('projects-message'), '');
    showMessage($('tasks-message'), '');
    renderSession();
    showMessage($('auth-message'), reason || 'You have been logged out.', reason ? 'error' : 'success');
  }

  async function onRegister(event) {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      const { data } = await api('/api/auth/register', { method: 'POST', body: formToObject(form) });
      form.reset();
      $('login-form').elements.email.value = data.email;
      showMessage($('auth-message'), `Account created for ${data.email}. You can now log in.`, 'success');
    } catch (err) {
      handleError($('auth-message'), err);
    }
  }

  async function onLogin(event) {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      const { data } = await api('/api/auth/login', { method: 'POST', body: formToObject(form) });
      form.reset();
      startSession(data);
    } catch (err) {
      handleError($('auth-message'), err);
    }
  }

  // ---------------------------------------------------------------------------
  // Projects
  // ---------------------------------------------------------------------------

  function highlightSelectedProject() {
    for (const button of $('project-list').querySelectorAll('button[data-id]')) {
      const selected = Boolean(state.selectedProject) && button.dataset.id === state.selectedProject.id;
      button.classList.toggle('selected', selected);
      button.setAttribute('aria-pressed', String(selected));
    }
  }

  function renderProjects(projects, pagination) {
    const list = $('project-list');
    list.replaceChildren();
    $('project-count').textContent = countLabel(pagination, 'project');

    if (projects.length === 0) {
      list.append(emptyItem('No projects yet. Create one above.'));
      return;
    }

    for (const project of projects) {
      const button = createElement('button', undefined, 'list-button');
      button.type = 'button';
      button.dataset.id = project.id;
      button.append(
        createElement('strong', project.name),
        createElement('span', project.description || 'No description', 'muted small'),
      );
      button.addEventListener('click', () => selectProject(project));

      const item = createElement('li');
      item.append(button);
      list.append(item);
    }
    highlightSelectedProject();
  }

  async function loadProjects() {
    try {
      const { data, pagination } = await api(`/api/projects?limit=${LIST_LIMIT}`);
      renderProjects(data, pagination);
    } catch (err) {
      handleError($('projects-message'), err);
    }
  }

  function selectProject(project) {
    state.selectedProject = project;
    highlightSelectedProject();
    $('tasks-heading').textContent = `Tasks: ${project.name}`;
    showMessage($('tasks-message'), '');
    renderSession();
    loadTasks();
  }

  async function onCreateProject(event) {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      const { data } = await api('/api/projects', { method: 'POST', body: formToObject(form) });
      form.reset();
      showMessage($('projects-message'), `Created project "${data.name}".`, 'success');
      await loadProjects();
      selectProject(data);
    } catch (err) {
      handleError($('projects-message'), err);
    }
  }

  // ---------------------------------------------------------------------------
  // Tasks
  // ---------------------------------------------------------------------------

  function tasksUrl(projectId) {
    return `/api/projects/${encodeURIComponent(projectId)}/tasks`;
  }

  function buildStatusSelect(task) {
    const select = createElement('select');
    select.setAttribute('aria-label', `Status of ${task.title}`);
    for (const [value, label] of Object.entries(STATUS_LABELS)) {
      const option = createElement('option', label);
      option.value = value;
      option.selected = value === task.status;
      select.append(option);
    }
    select.addEventListener('change', () => updateTaskStatus(task, select.value));
    return select;
  }

  function renderTasks(tasks, pagination) {
    const list = $('task-list');
    list.replaceChildren();
    $('task-count').textContent = countLabel(pagination, 'task');

    if (tasks.length === 0) {
      list.append(emptyItem('No tasks match. Add one above or change the filters.'));
      return;
    }

    for (const task of tasks) {
      const details = createElement('div', undefined, 'task-details');
      details.append(createElement('strong', task.title));

      const meta = createElement('div', undefined, 'task-meta');
      meta.append(createElement('span', task.priority, `pill pill-${task.priority}`));
      if (task.dueDate) meta.append(createElement('span', `due ${task.dueDate.slice(0, 10)}`, 'muted small'));
      details.append(meta);

      const item = createElement('li', undefined, `task status-${task.status}`);
      item.append(details, buildStatusSelect(task));
      list.append(item);
    }
  }

  async function loadTasks() {
    const project = state.selectedProject;
    if (!project) return;

    const params = new URLSearchParams({ limit: String(LIST_LIMIT) });
    const status = $('filter-status').value;
    const priority = $('filter-priority').value;
    if (status) params.set('status', status);
    if (priority) params.set('priority', priority);

    try {
      const { data, pagination } = await api(`${tasksUrl(project.id)}?${params}`);
      // Ignore stale responses if the user switched projects while this request was in flight.
      if (state.selectedProject && state.selectedProject.id === project.id) renderTasks(data, pagination);
    } catch (err) {
      handleError($('tasks-message'), err);
    }
  }

  async function onCreateTask(event) {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      const { data } = await api(tasksUrl(state.selectedProject.id), { method: 'POST', body: formToObject(form) });
      form.reset();
      showMessage($('tasks-message'), `Added task "${data.title}".`, 'success');
      await loadTasks();
    } catch (err) {
      handleError($('tasks-message'), err);
    }
  }

  async function updateTaskStatus(task, status) {
    try {
      await api(`${tasksUrl(task.projectId)}/${encodeURIComponent(task.id)}`, { method: 'PATCH', body: { status } });
      showMessage($('tasks-message'), `"${task.title}" is now ${STATUS_LABELS[status]}.`, 'success');
    } catch (err) {
      handleError($('tasks-message'), err);
    }
    // Reload either way: refreshes filters on success, restores the old value on failure.
    await loadTasks();
  }

  // ---------------------------------------------------------------------------
  // Wire up
  // ---------------------------------------------------------------------------

  $('register-form').addEventListener('submit', onRegister);
  $('login-form').addEventListener('submit', onLogin);
  $('logout-button').addEventListener('click', () => logout());
  $('project-form').addEventListener('submit', onCreateProject);
  $('task-form').addEventListener('submit', onCreateTask);
  $('filter-status').addEventListener('change', loadTasks);
  $('filter-priority').addEventListener('change', loadTasks);

  renderSession();
  checkHealth();
  setInterval(checkHealth, HEALTH_REFRESH_MS);
})();
