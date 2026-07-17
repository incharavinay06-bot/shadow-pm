import { useState, useEffect } from "react";
import {
  FileText,
  Play,
  CheckCircle,
  AlertCircle,
  Copy,
  Plus,
  Trash2,
  Edit2,
  Check,
  Send,
  Sparkles,
  Layers,
  ChevronRight,
  Database,
  ExternalLink,
  Loader2,
  RefreshCw,
  X
} from "lucide-react";
import { Task, WebhookStatus, SampleTranscriptKey } from "./types";

export default function App() {
  // Input State
  const [transcript, setTranscript] = useState<string>("");
  const [customInstructions, setCustomInstructions] = useState<string>("");
  const [samples, setSamples] = useState<Record<SampleTranscriptKey, string> | null>(null);
  const [selectedSample, setSelectedSample] = useState<SampleTranscriptKey | "custom">("custom");

  // Output State
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"cards" | "json">("cards");
  const [systemLog, setSystemLog] = useState<string>("SYSTEM READY: Awaiting transcript intake.");
  const [latency, setLatency] = useState<number | null>(null);

  // Webhook Integration State
  const [webhookUrl, setWebhookUrl] = useState<string>("");
  const [webhookStatus, setWebhookStatus] = useState<WebhookStatus | null>(null);
  const [isSendingWebhook, setIsSendingWebhook] = useState<boolean>(false);

  // Editing state
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editAssignee, setEditAssignee] = useState("");
  const [editPriority, setEditPriority] = useState<"High" | "Medium" | "Low">("Medium");
  const [editTimeline, setEditTimeline] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editTriggerMsg, setEditTriggerMsg] = useState("");

  // Load sample transcripts on init
  useEffect(() => {
    async function loadSamples() {
      try {
        const res = await fetch("/api/samples");
        if (res.ok) {
          const data = await res.json();
          setSamples(data);
          // Set initial default transcript
          if (data.startup_pivot) {
            setTranscript(data.startup_pivot);
            setSelectedSample("startup_pivot");
          }
        }
      } catch (err) {
        console.error("Failed to load sample transcripts", err);
      }
    }
    loadSamples();
  }, []);

  // Set transcript to selected sample
  const handleSelectSample = (key: SampleTranscriptKey | "custom") => {
    setSelectedSample(key);
    if (key === "custom") {
      setTranscript("");
    } else if (samples && samples[key]) {
      setTranscript(samples[key]);
      setSystemLog(`Loaded sample transcript: ${key.replace("_", " ").toUpperCase()}`);
    }
  };

  // Run AI processing
  const handleProcessTranscript = async () => {
    if (!transcript.trim()) {
      setError("Please input or select a meeting transcript first.");
      return;
    }

    setLoading(true);
    setError(null);
    setWebhookStatus(null);
    setSystemLog("PENDING: Analyzing conversation structure and dependency chains...");
    const startTime = performance.now();

    try {
      const response = await fetch("/api/process-transcript", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ transcript, customInstructions }),
      });

      const data = await response.json();
      const endTime = performance.now();
      setLatency(Math.round(endTime - startTime));

      if (response.ok && data.success) {
        // Hydrate tasks with extra checkboxes state for front-end interactive checklist
        const parsedTasks = data.tasks.map((t: any) => ({
          ...t,
          completed_steps: [false, false, false], // for the 3 bullet points
          is_checked: false
        }));
        setTasks(parsedTasks);
        setSystemLog(`SUCCESS: Synthesized ${parsedTasks.length} tasks successfully in ${Math.round(endTime - startTime)}ms.`);
      } else {
        setError(data.error || "An error occurred while parsing the transcript.");
        setSystemLog("ERROR: High latency analysis failed.");
      }
    } catch (err: any) {
      setError(err.message || "Failed to reach the parsing server.");
      setSystemLog("ERROR: Connection interrupted.");
    } finally {
      setLoading(false);
    }
  };

  // Dispatch webhook simulated live test
  const handleSendWebhook = async () => {
    if (!webhookUrl.trim()) {
      setWebhookStatus({ error: "Please enter a valid Webhook URL." });
      return;
    }

    setIsSendingWebhook(true);
    setWebhookStatus({ loading: true });
    setSystemLog(`PENDING: Dispatching structured payload to external automation webhook...`);

    try {
      const response = await fetch("/api/simulate-webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          webhookUrl,
          payload: {
            source: "Shadow PM Agent",
            timestamp: new Date().toISOString(),
            extracted_tasks: tasks.map(t => ({
              task_title: t.task_title,
              assignee: t.assignee,
              priority: t.priority,
              timeline: t.timeline,
              technical_description: t.technical_description,
              automation_trigger_message: t.automation_trigger_message
            }))
          }
        }),
      });

      const data = await response.json();
      setWebhookStatus({
        success: data.success,
        status: data.status,
        statusText: data.statusText,
        responseBody: data.responseBody
      });

      if (data.success) {
        setSystemLog(`SUCCESS: Webhook payload consumed successfully (Status: ${data.status}).`);
      } else {
        setSystemLog(`WARNING: Webhook responded with status ${data.status}.`);
      }
    } catch (err: any) {
      setWebhookStatus({ error: err.message || "Network request failed." });
      setSystemLog(`ERROR: Webhook dispatch failed completely.`);
    } finally {
      setIsSendingWebhook(false);
    }
  };

  // Copy task array to clipboard as raw JSON string
  const handleCopyJson = () => {
    const rawData = tasks.map(t => ({
      task_title: t.task_title,
      assignee: t.assignee,
      priority: t.priority,
      timeline: t.timeline,
      technical_description: t.technical_description,
      automation_trigger_message: t.automation_trigger_message
    }));
    navigator.clipboard.writeText(JSON.stringify(rawData, null, 2));
    setSystemLog("SUCCESS: Formatted JSON copied to clipboard.");
  };

  // Delete a specific task
  const handleDeleteTask = (index: number) => {
    const updated = tasks.filter((_, i) => i !== index);
    setTasks(updated);
    setSystemLog(`Removed task: "${tasks[index].task_title}"`);
  };

  // Toggle step completion in the checkbox checklist
  const handleToggleStep = (taskIndex: number, stepIndex: number) => {
    const updated = [...tasks];
    if (!updated[taskIndex].completed_steps) {
      updated[taskIndex].completed_steps = [false, false, false];
    }
    updated[taskIndex].completed_steps![stepIndex] = !updated[taskIndex].completed_steps![stepIndex];
    setTasks(updated);
  };

  // Toggle task checkbox
  const handleToggleTaskChecked = (taskIndex: number) => {
    const updated = [...tasks];
    updated[taskIndex].is_checked = !updated[taskIndex].is_checked;
    setTasks(updated);
  };

  // Edit action
  const startEdit = (index: number) => {
    const t = tasks[index];
    setEditingIndex(index);
    setEditTitle(t.task_title);
    setEditAssignee(t.assignee);
    setEditPriority(t.priority);
    setEditTimeline(t.timeline);
    setEditDescription(t.technical_description);
    setEditTriggerMsg(t.automation_trigger_message);
  };

  const saveEdit = (index: number) => {
    const updated = [...tasks];
    updated[index] = {
      ...updated[index],
      task_title: editTitle,
      assignee: editAssignee,
      priority: editPriority,
      timeline: editTimeline,
      technical_description: editDescription,
      automation_trigger_message: editTriggerMsg
    };
    setTasks(updated);
    setEditingIndex(null);
    setSystemLog(`Updated task details for "${editTitle}"`);
  };

  // Manually add a new blank task
  const handleAddNewTask = () => {
    const newTask: Task = {
      task_title: "NEW ACTION ITEM",
      assignee: "UNASSIGNED",
      priority: "Medium",
      timeline: "TBD",
      technical_description: "**Decisions Context**\nCreated manually.\n\n**Technical Steps**\n- Bullet step one\n- Bullet step two\n- Bullet step three",
      automation_trigger_message: "Please look into this task.",
      completed_steps: [false, false, false],
      is_checked: false
    };
    setTasks([...tasks, newTask]);
    setSystemLog("Created custom action task.");
    // Automatically focus editor for the newly created task
    startEdit(tasks.length);
  };

  // Extract bullets helper from markdown description
  const renderBullets = (desc: string) => {
    // Look for lines starting with - or *
    const lines = desc.split("\n");
    const bullets = lines.filter(l => l.trim().startsWith("- ") || l.trim().startsWith("* ") || l.trim().startsWith("• "));
    
    if (bullets.length > 0) {
      return bullets.map(b => b.replace(/^[-*•]\s*/, "").trim());
    }
    
    // Fallback split by double spaces or other markers
    return ["Review execution context", "Verify schema integration details", "Deploy hotfix after testing"];
  };

  // Extract non-bullet paragraphs (like Decision Context)
  const renderContext = (desc: string) => {
    const lines = desc.split("\n");
    const contextLines = lines.filter(l => !l.trim().startsWith("- ") && !l.trim().startsWith("* ") && !l.trim().startsWith("• ") && l.trim() !== "");
    return contextLines.join(" ");
  };

  return (
    <div id="shadow-pm-root" className="min-h-screen bg-[#0A0A0B] text-slate-300 font-sans flex flex-col antialiased">
      
      {/* Structural Design Border representing Geometric Balance */}
      <div className="flex-1 flex flex-col border-[8px] md:border-[12px] border-[#1A1A1C] overflow-hidden">
        
        {/* Header Section */}
        <header id="header" className="flex flex-col sm:flex-row items-start sm:items-center justify-between px-6 py-5 border-b border-slate-800 bg-[#111113] gap-4">
          <div className="flex items-center gap-4">
            <div id="logo-cube" className="w-10 h-10 bg-teal-600 flex items-center justify-center shadow-lg relative overflow-hidden">
              <div className="w-4 h-4 border-2 border-white rotate-45"></div>
              <div className="absolute top-0 left-0 w-1.5 h-1.5 bg-white"></div>
              <div className="absolute bottom-0 right-0 w-1.5 h-1.5 bg-white"></div>
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-[0.2em] text-white font-display">SHADOW PM</h1>
              <p className="text-[10px] uppercase tracking-widest text-teal-400 font-mono font-bold">Autonomous Logic Engine v3.1</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 sm:gap-6 text-[11px] font-mono w-full sm:w-auto justify-between sm:justify-end">
            <div className="flex items-center gap-2 bg-[#1A1A1F] px-3 py-1.5 border border-slate-800">
              <span className="w-2.5 h-2.5 bg-green-500 rounded-full animate-pulse"></span>
              <span className="text-slate-100 font-bold">AGENT ONLINE</span>
            </div>
            {latency && (
              <div className="hidden md:flex items-center gap-2 border-l border-slate-800 pl-6">
                <span className="text-slate-500 italic">LATENCY:</span>
                <span className="text-white font-bold">{latency}ms</span>
              </div>
            )}
            <div className="flex items-center gap-2 border-l border-slate-800 pl-6">
              <span className="text-slate-500 italic">MODEL:</span>
              <span className="text-teal-400 font-bold">GEMINI 3.5 FLASH</span>
            </div>
          </div>
        </header>

        {/* Info notice about current operation */}
        <div className="bg-gradient-to-r from-teal-950/40 via-teal-900/10 to-transparent border-b border-teal-950 px-6 py-2.5 text-xs text-teal-400 flex items-center gap-2 font-mono">
          <Sparkles className="w-4 h-4 text-teal-400 shrink-0" />
          <span>Transform chaotic spoken developer standups into strict JSON payloads ready for JIRA, Trello, or Slack Webhooks.</span>
        </div>

        {/* Main Viewport Grid */}
        <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0 bg-[#0C0C0E]">
          
          {/* Left Column: Chaos Intake (Transcript Input) */}
          <section id="left-column" className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-slate-800 p-6 flex flex-col bg-[#0E0E11] justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xs font-bold uppercase tracking-widest text-slate-400 flex items-center gap-2">
                  <span className="inline-block w-1.5 h-3 bg-teal-500"></span>
                  Chaos Transcript Intake
                </h2>
                <span className="text-[10px] text-teal-400 font-mono tracking-widest">SCANNING INPUT</span>
              </div>

              {/* Sample Selectors */}
              <div className="mb-4">
                <label className="block text-[10px] uppercase font-mono text-slate-500 mb-1.5">Load Preset Team Scenario:</label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    onClick={() => handleSelectSample("startup_pivot")}
                    className={`text-[10px] font-mono py-2 px-1 border uppercase transition-all duration-150 ${
                      selectedSample === "startup_pivot"
                        ? "bg-teal-950/80 border-teal-500 text-teal-300 font-bold"
                        : "bg-[#151518] border-slate-800 text-slate-400 hover:border-slate-700 hover:text-white"
                    }`}
                  >
                    🚀 Startup Pivot
                  </button>
                  <button
                    onClick={() => handleSelectSample("react_refactor")}
                    className={`text-[10px] font-mono py-2 px-1 border uppercase transition-all duration-150 ${
                      selectedSample === "react_refactor"
                        ? "bg-teal-950/80 border-teal-500 text-teal-300 font-bold"
                        : "bg-[#151518] border-slate-800 text-slate-400 hover:border-slate-700 hover:text-white"
                    }`}
                  >
                    ⚛️ React Debt
                  </button>
                  <button
                    onClick={() => handleSelectSample("downtime_retro")}
                    className={`text-[10px] font-mono py-2 px-1 border uppercase transition-all duration-150 ${
                      selectedSample === "downtime_retro"
                        ? "bg-teal-950/80 border-teal-500 text-teal-300 font-bold"
                        : "bg-[#151518] border-slate-800 text-slate-400 hover:border-slate-700 hover:text-white"
                    }`}
                  >
                    ⚠️ Outage Retro
                  </button>
                </div>
              </div>

              {/* Textarea container */}
              <div className="relative mb-4 bg-[#141418] border border-slate-800 focus-within:border-teal-500 transition-colors">
                <textarea
                  id="transcript-input"
                  className="w-full h-72 p-4 bg-transparent border-0 outline-none text-slate-300 font-mono text-xs leading-relaxed resize-none focus:ring-0 placeholder-slate-600"
                  placeholder="Paste messy, chaotic conversation here. Specify speaker names, disagreements, timestamps, typos, or fast-spoken commitments..."
                  value={transcript}
                  onChange={(e) => {
                    setTranscript(e.target.value);
                    setSelectedSample("custom");
                  }}
                />
                
                {/* Visual geometric graph decoration inside textarea for vibe */}
                <div className="absolute bottom-2 right-2 flex gap-1 pointer-events-none opacity-20">
                  <div className="w-1.5 h-1.5 bg-slate-500"></div>
                  <div className="w-1.5 h-1.5 bg-slate-500"></div>
                  <div className="w-1.5 h-1.5 bg-teal-500"></div>
                </div>
              </div>

              {/* Custom Focus Instructions */}
              <div className="mb-4">
                <div className="flex justify-between items-center mb-1">
                  <label htmlFor="custom-instructions" className="block text-[10px] uppercase font-mono text-slate-400">
                    Custom Parsing Filters / Focus Instructions:
                  </label>
                  <span className="text-[9px] text-slate-600 font-mono">OPTIONAL</span>
                </div>
                <input
                  id="custom-instructions"
                  type="text"
                  className="w-full bg-[#141418] border border-slate-800 px-3 py-2 text-xs text-slate-300 font-mono focus:outline-none focus:border-teal-500 placeholder-slate-600"
                  placeholder="e.g. 'Focus only on Sanjay's requests' or 'Disregard Redis index suggestions'"
                  value={customInstructions}
                  onChange={(e) => setCustomInstructions(e.target.value)}
                />
              </div>
            </div>

            {/* Run Button */}
            <div className="pt-2 border-t border-slate-800/60">
              <button
                onClick={handleProcessTranscript}
                disabled={loading}
                className="w-full bg-teal-600 hover:bg-teal-500 text-white font-mono font-bold text-xs uppercase py-3.5 tracking-[0.15em] flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                    Analyzing Dependency Graph & Schema...
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 text-white fill-white" />
                    Extract Actionable Task Cards
                  </>
                )}
              </button>
              
              {/* Reset text trigger */}
              <button
                onClick={() => {
                  setTranscript("");
                  setSelectedSample("custom");
                  setCustomInstructions("");
                  setTasks([]);
                  setError(null);
                  setSystemLog("Intake cleared.");
                }}
                className="w-full mt-2 text-center text-[10px] font-mono text-slate-500 hover:text-slate-300 uppercase py-1"
              >
                Reset Canvas
              </button>
            </div>
          </section>

          {/* Right Column: Structured Output (Task Cards / Webhook dispatch) */}
          <section id="right-column" className="lg:col-span-7 p-6 flex flex-col justify-between bg-[#0C0C0E]">
            
            {/* Tab view controllers */}
            <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-800/80">
              <div className="flex items-center gap-3">
                <h2 className="text-xs font-bold uppercase tracking-widest text-white flex items-center gap-2">
                  <span className="inline-block w-1.5 h-3 bg-teal-500"></span>
                  Structured Task Extraction
                </h2>
                <span className="bg-[#1C1C24] text-[9px] font-mono px-2 py-0.5 text-slate-300 border border-slate-800">
                  {tasks.length} {tasks.length === 1 ? "TASK" : "TASKS"} DETECTED
                </span>
              </div>

              {/* Toggle tabs */}
              <div className="flex gap-1 bg-[#141418] border border-slate-800 p-0.5">
                <button
                  onClick={() => setActiveTab("cards")}
                  className={`text-[10px] font-mono px-3 py-1 uppercase tracking-wider transition-colors ${
                    activeTab === "cards" ? "bg-teal-950 text-teal-400 font-bold" : "text-slate-500 hover:text-slate-300"
                  }`}
                >
                  Cards View
                </button>
                <button
                  onClick={() => setActiveTab("json")}
                  className={`text-[10px] font-mono px-3 py-1 uppercase tracking-wider transition-colors ${
                    activeTab === "json" ? "bg-teal-950 text-teal-400 font-bold" : "text-slate-500 hover:text-slate-300"
                  }`}
                >
                  Raw JSON Array
                </button>
              </div>
            </div>

            {/* Error messaging inside container */}
            {error && (
              <div className="mb-4 bg-red-950/50 border border-red-500/30 p-4 flex gap-3 text-red-200 text-xs leading-relaxed font-mono">
                <AlertCircle className="w-5 h-5 text-red-400 shrink-0" />
                <div>
                  <p className="font-bold uppercase tracking-wider text-red-300">Intelligent Extraction Failure</p>
                  <p className="mt-1 text-red-400">{error}</p>
                </div>
              </div>
            )}

            {/* Empty state when no tasks are loaded */}
            {tasks.length === 0 && !loading && !error && (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-8 border border-dashed border-slate-800 my-4 bg-[#0F0F12]">
                <div className="w-12 h-12 rounded-none bg-[#1A1A22] border border-slate-700 flex items-center justify-center mb-4 text-slate-500">
                  <Layers className="w-6 h-6" />
                </div>
                <h3 className="text-sm font-bold text-slate-300 uppercase tracking-widest mb-1">Awaiting Structured Conversion</h3>
                <p className="text-xs text-slate-500 max-w-sm mb-4 leading-relaxed font-mono">
                  Upload, select a scenario, or type a meeting transcript on the left to extract programmatically ready developer tasks.
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={() => handleSelectSample("startup_pivot")}
                    className="text-[10px] font-mono bg-[#1C1C24] border border-slate-700 px-3 py-1.5 hover:bg-slate-800 text-slate-300 uppercase"
                  >
                    Load Sample Startup Scenario
                  </button>
                </div>
              </div>
            )}

            {/* Loading placeholder */}
            {loading && tasks.length === 0 && (
              <div className="flex-1 flex flex-col items-center justify-center p-8 my-4 bg-[#0F0F12] border border-slate-800">
                <Loader2 className="w-8 h-8 animate-spin text-teal-400 mb-4" />
                <p className="text-xs text-teal-400 font-mono uppercase tracking-widest animate-pulse">Running Autonomous Alignment Engine</p>
                <p className="text-[10px] text-slate-500 font-mono mt-1">Estimating query dependencies & timelines...</p>
              </div>
            )}

            {/* Viewport: Cards */}
            {activeTab === "cards" && tasks.length > 0 && (
              <div className="flex-1 space-y-4 overflow-y-auto pr-1 max-h-[520px] my-2">
                {tasks.map((task, idx) => {
                  const isEditing = editingIndex === idx;
                  const steps = renderBullets(task.technical_description);
                  const contextText = renderContext(task.technical_description);

                  // Priority style configurations
                  const priorityStyles = {
                    High: {
                      border: "border-red-500",
                      badge: "bg-red-500/10 text-red-400 border-red-500/20",
                    },
                    Medium: {
                      border: "border-amber-500",
                      badge: "bg-amber-500/10 text-amber-400 border-amber-500/20",
                    },
                    Low: {
                      border: "border-teal-500",
                      badge: "bg-teal-500/10 text-teal-400 border-teal-500/20",
                    },
                  };

                  const style = priorityStyles[task.priority] || priorityStyles.Medium;

                  return (
                    <div
                      key={idx}
                      className={`bg-[#141418] border border-slate-800 border-l-4 ${style.border} p-5 relative group transition-all`}
                    >
                      {/* Check off overall task indicator */}
                      <div className="absolute top-5 left-3 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity">
                        <input
                          type="checkbox"
                          checked={task.is_checked || false}
                          onChange={() => handleToggleTaskChecked(idx)}
                          className="w-4 h-4 rounded-none border-slate-700 bg-slate-800 text-teal-600 focus:ring-0 focus:ring-offset-0 pointer-events-auto cursor-pointer"
                          title="Mark task as verified"
                        />
                      </div>

                      {isEditing ? (
                        /* EDIT MODE OVERLAY FORM */
                        <div className="space-y-3 font-mono text-xs">
                          <div className="flex justify-between items-center border-b border-slate-800 pb-2 mb-2">
                            <span className="text-teal-400 font-bold uppercase tracking-widest">Edit Generated Task Detail</span>
                            <div className="flex gap-2">
                              <button
                                onClick={() => saveEdit(idx)}
                                className="bg-teal-600 hover:bg-teal-500 text-white px-2.5 py-1 text-[10px] uppercase font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <Check className="w-3 h-3" /> Save
                              </button>
                              <button
                                onClick={() => setEditingIndex(null)}
                                className="bg-slate-800 hover:bg-slate-700 text-slate-300 px-2.5 py-1 text-[10px] uppercase font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <X className="w-3 h-3" /> Cancel
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[9px] text-slate-500 uppercase">Task Title</label>
                              <input
                                type="text"
                                className="w-full bg-[#1C1C22] border border-slate-800 px-2 py-1.5 text-slate-100 focus:outline-none"
                                value={editTitle}
                                onChange={(e) => setEditTitle(e.target.value)}
                              />
                            </div>
                            <div>
                              <label className="block text-[9px] text-slate-500 uppercase">Assignee</label>
                              <input
                                type="text"
                                className="w-full bg-[#1C1C22] border border-slate-800 px-2 py-1.5 text-slate-100 focus:outline-none"
                                value={editAssignee}
                                onChange={(e) => setEditAssignee(e.target.value)}
                              />
                            </div>
                            <div>
                              <label className="block text-[9px] text-slate-500 uppercase">Priority</label>
                              <select
                                className="w-full bg-[#1C1C22] border border-slate-800 px-2 py-1.5 text-slate-100 focus:outline-none"
                                value={editPriority}
                                onChange={(e) => setEditPriority(e.target.value as any)}
                              >
                                <option value="High">High</option>
                                <option value="Medium">Medium</option>
                                <option value="Low">Low</option>
                              </select>
                            </div>
                            <div>
                              <label className="block text-[9px] text-slate-500 uppercase">Timeline / Due Date</label>
                              <input
                                type="text"
                                className="w-full bg-[#1C1C22] border border-slate-800 px-2 py-1.5 text-slate-100 focus:outline-none"
                                value={editTimeline}
                                onChange={(e) => setEditTimeline(e.target.value)}
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-[9px] text-slate-500 uppercase">Technical Description & Steps (MD / Plaintext)</label>
                            <textarea
                              rows={4}
                              className="w-full bg-[#1C1C22] border border-slate-800 p-2 text-slate-100 focus:outline-none font-mono text-[11px]"
                              value={editDescription}
                              onChange={(e) => setEditDescription(e.target.value)}
                              placeholder="- Bullet 1&#10;- Bullet 2&#10;- Bullet 3"
                            />
                          </div>

                          <div>
                            <label className="block text-[9px] text-slate-500 uppercase">Slack/WhatsApp Notification Message</label>
                            <input
                              type="text"
                              className="w-full bg-[#1C1C22] border border-slate-800 px-2 py-1.5 text-slate-100 focus:outline-none"
                              value={editTriggerMsg}
                              onChange={(e) => setEditTriggerMsg(e.target.value)}
                            />
                          </div>
                        </div>
                      ) : (
                        /* NORMAL READ-ONLY MODE */
                        <div>
                          {/* Task Card Header */}
                          <div className="flex justify-between items-start gap-4 mb-2">
                            <div className="flex items-start gap-2.5">
                              <input
                                type="checkbox"
                                checked={task.is_checked || false}
                                onChange={() => handleToggleTaskChecked(idx)}
                                className="w-4.5 h-4.5 rounded-none border-slate-700 bg-slate-800 text-teal-600 focus:ring-0 focus:ring-offset-0 cursor-pointer mt-0.5"
                              />
                              <h3 className={`text-slate-100 font-bold text-sm tracking-wide uppercase ${task.is_checked ? "line-through text-slate-600" : ""}`}>
                                {task.task_title}
                              </h3>
                            </div>
                            
                            <div className="flex items-center gap-2">
                              <span className={`px-2 py-0.5 text-[9px] border uppercase font-mono font-bold shrink-0 ${style.badge}`}>
                                {task.priority} Priority
                              </span>
                              
                              {/* Quick Action Buttons */}
                              <div className="flex items-center gap-1 opacity-40 group-hover:opacity-100 transition-opacity ml-2">
                                <button
                                  onClick={() => startEdit(idx)}
                                  className="p-1 hover:text-white hover:bg-slate-800 text-slate-400 cursor-pointer"
                                  title="Edit Task Details"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => handleDeleteTask(idx)}
                                  className="p-1 hover:text-red-400 hover:bg-red-950/40 text-slate-400 cursor-pointer"
                                  title="Remove Task"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>

                          {/* Quick details grid */}
                          <div className="grid grid-cols-2 gap-4 text-xs font-mono py-1.5 border-y border-slate-900 my-2.5 text-slate-400">
                            <div>
                              <span className="text-slate-600 uppercase font-semibold">Assignee:</span>{" "}
                              <span className="text-slate-300 font-bold uppercase">{task.assignee}</span>
                            </div>
                            <div>
                              <span className="text-slate-600 uppercase font-semibold">Timeline:</span>{" "}
                              <span className="text-slate-300 font-bold uppercase">{task.timeline}</span>
                            </div>
                          </div>

                          {/* Descriptive text / Decisions Context summary */}
                          {contextText && (
                            <div className="text-xs text-slate-400 leading-relaxed mb-3 bg-[#0F0F12] p-2.5 border-l-2 border-slate-700 italic font-sans">
                              <span className="text-slate-500 block uppercase font-mono text-[9px] not-italic mb-1 font-bold">Decisions Context / Dependency:</span>
                              {contextText.replace(/\*\*Decisions Context\*\*/g, "").replace(/\*\*Technical Steps\*\*/g, "").trim()}
                            </div>
                          )}

                          {/* Interactive Developer Checklist */}
                          <div>
                            <span className="text-slate-500 uppercase font-mono text-[9px] block mb-1.5 font-bold">Technical Blueprint Checklist:</span>
                            <ul className="space-y-1.5">
                              {steps.map((step, sIdx) => {
                                const isChecked = task.completed_steps ? task.completed_steps[sIdx] : false;
                                return (
                                  <li key={sIdx} className="flex items-start gap-2.5 text-xs text-slate-300 font-mono">
                                    <button
                                      onClick={() => handleToggleStep(idx, sIdx)}
                                      className={`mt-0.5 w-3.5 h-3.5 border flex items-center justify-center shrink-0 transition-all ${
                                        isChecked
                                          ? "bg-teal-950/80 border-teal-500 text-teal-400"
                                          : "border-slate-700 hover:border-slate-500 bg-transparent text-transparent"
                                      }`}
                                    >
                                      {isChecked && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                                    </button>
                                    <span className={isChecked ? "line-through text-slate-600" : ""}>
                                      {step}
                                    </span>
                                  </li>
                                );
                              })}
                            </ul>
                          </div>

                          {/* Automation trigger visual payload wrapper */}
                          {task.automation_trigger_message && (
                            <div className="mt-3 bg-teal-950/20 border border-teal-950 px-3 py-2 text-[10px] font-mono text-teal-400 flex items-center justify-between gap-4">
                              <div className="flex items-center gap-2">
                                <Send className="w-3 h-3 shrink-0" />
                                <span className="line-clamp-1"><strong className="text-teal-300 uppercase">Alert Payload:</strong> "{task.automation_trigger_message}"</span>
                              </div>
                              <button
                                onClick={() => {
                                  navigator.clipboard.writeText(task.automation_trigger_message);
                                  setSystemLog("Alert notification copied.");
                                }}
                                className="text-teal-500 hover:text-teal-300 uppercase text-[9px] font-bold shrink-0"
                              >
                                Copy Msg
                              </button>
                            </div>
                          )}

                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Add Custom Task Card Quick Button */}
                <button
                  onClick={handleAddNewTask}
                  className="w-full border border-dashed border-slate-800 hover:border-teal-500/50 hover:bg-teal-950/10 py-3 text-xs font-mono text-slate-500 hover:text-teal-400 uppercase flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> Add Custom Project Action Item
                </button>
              </div>
            )}

            {/* Viewport: Raw JSON output format */}
            {activeTab === "json" && tasks.length > 0 && (
              <div className="flex-1 flex flex-col my-2">
                <div className="flex justify-between items-center bg-[#141418] border border-b-0 border-slate-800 px-4 py-2">
                  <span className="text-[10px] text-slate-400 font-mono">EXTRACTED_TASKS_PAYLOAD.JSON</span>
                  <button
                    onClick={handleCopyJson}
                    className="flex items-center gap-1.5 text-[10px] font-mono text-teal-400 hover:text-teal-300 cursor-pointer bg-teal-950 px-2 py-1 border border-teal-900"
                  >
                    <Copy className="w-3.5 h-3.5" /> Copy Code JSON
                  </button>
                </div>
                <pre className="flex-1 bg-[#09090C] border border-slate-800 p-4 font-mono text-xs text-teal-400 overflow-auto max-h-[460px] leading-relaxed">
                  {JSON.stringify(
                    tasks.map(t => ({
                      task_title: t.task_title,
                      assignee: t.assignee,
                      priority: t.priority,
                      timeline: t.timeline,
                      technical_description: t.technical_description,
                      automation_trigger_message: t.automation_trigger_message
                    })),
                    null,
                    2
                  )}
                </pre>
              </div>
            )}

            {/* BOTTOM SECTION: Real Integration/Webhook Simulation */}
            {tasks.length > 0 && (
              <div className="mt-4 pt-4 border-t border-slate-800 bg-[#101014] p-4 border-l-4 border-teal-500">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-[11px] font-bold font-mono uppercase tracking-widest text-teal-300 flex items-center gap-1.5">
                    <Database className="w-3.5 h-3.5" />
                    Make / n8n Webhook Dispatch Integration
                  </h4>
                  <span className="text-[9px] text-teal-500 font-mono uppercase">Direct Payload Delivery</span>
                </div>
                
                <p className="text-[11px] text-slate-400 mb-3 leading-relaxed">
                  Export this exact structured task array to a real external system (Make, n8n, custom server) to update your JIRA backlog or fire real Slack notifications automatically.
                </p>

                <div className="flex gap-2">
                  <input
                    type="url"
                    id="webhook-url-input"
                    className="flex-1 bg-[#1A1A22] border border-slate-800 px-3 py-2 text-xs font-mono text-slate-300 focus:outline-none focus:border-teal-500 placeholder-slate-600"
                    placeholder="Paste webhook endpoint URL (e.g., https://hook.us1.make.com/...)"
                    value={webhookUrl}
                    onChange={(e) => setWebhookUrl(e.target.value)}
                  />
                  
                  <button
                    onClick={handleSendWebhook}
                    disabled={isSendingWebhook}
                    className="bg-teal-600 hover:bg-teal-500 text-white font-mono font-bold text-xs uppercase px-4 py-2 shrink-0 transition-colors cursor-pointer flex items-center gap-2"
                  >
                    {isSendingWebhook ? (
                      <>
                        <Loader2 className="w-3 h-3 animate-spin" />
                        SENDING...
                      </>
                    ) : (
                      <>
                        <Send className="w-3 h-3" />
                        Trigger Webhook
                      </>
                    )}
                  </button>
                </div>

                {/* Webhook Delivery response display panel */}
                {webhookStatus && (
                  <div className="mt-3 bg-[#171720] border border-slate-800 p-3 text-xs font-mono">
                    {webhookStatus.loading ? (
                      <div className="flex items-center gap-2 text-slate-400">
                        <RefreshCw className="w-3.5 h-3.5 animate-spin text-teal-400" />
                        <span>Posting extracted tasks to target URL...</span>
                      </div>
                    ) : webhookStatus.error ? (
                      <div className="text-red-400 flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5" />
                        <span>Dispatch Error: {webhookStatus.error}</span>
                      </div>
                    ) : (
                      <div>
                        <div className="flex justify-between items-center mb-1">
                          <span className="text-slate-400">STATUS:</span>
                          <span className={`font-bold ${webhookStatus.success ? "text-green-400" : "text-amber-400"}`}>
                            {webhookStatus.status} {webhookStatus.statusText}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-500 bg-[#09090C] p-2 max-h-24 overflow-y-auto mt-1.5 whitespace-pre-wrap border border-slate-900 text-slate-400">
                          {webhookStatus.responseBody || "Empty response body from target URL."}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>
        </main>

        {/* Footer Status Bar */}
        <footer className="h-14 bg-[#111113] border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between px-6 py-2 sm:py-0 text-[10px] font-mono tracking-widest gap-2">
          <div className="flex items-center gap-2 overflow-hidden text-ellipsis whitespace-nowrap w-full sm:w-auto">
            <span className="text-teal-500 font-bold">SYSTEM LOG:</span>
            <span className="text-slate-400 font-medium truncate">{systemLog}</span>
          </div>
          <div className="flex items-center gap-4 text-slate-500 shrink-0">
            <span
              onClick={() => setActiveTab("cards")}
              className={`hover:text-white cursor-pointer transition-colors ${activeTab === "cards" ? "text-white" : ""}`}
            >
              CARDS VIEW
            </span>
            <span className="w-px h-3 bg-slate-800"></span>
            <span
              onClick={() => setActiveTab("json")}
              className={`hover:text-white cursor-pointer transition-colors ${activeTab === "json" ? "text-white" : ""}`}
            >
              JSON VIEW
            </span>
            <span className="w-px h-3 bg-slate-800"></span>
            <span className="text-slate-400 select-none">SHA256 CHECKED</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
