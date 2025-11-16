import React, { useRef, useState, useEffect } from 'react';
import { saveWorkflow, loadWorkflow } from '../../utils/workflowStorage';
import NodeCreationMenu from './NodeCreationMenu';
import { useWorkflow } from '../../contexts/WorkflowContext';
import killSwitch from '../../utils/killSwitch';
import safetyLimits from '../../utils/safetyLimits';

const Toolbar = ({ onLoadWorkflow }) => {
  const fileInputRef = useRef(null);
  const [showNodeMenu, setShowNodeMenu] = useState(false);
  const [isExecuting, setIsExecuting] = useState(false);
  const [killSwitchActive, setKillSwitchActive] = useState(killSwitch.isEnabled());
  const [showSafetyPanel, setShowSafetyPanel] = useState(false);
  const { workflow, addNode } = useWorkflow();

  // Subscribe to kill switch changes
  useEffect(() => {
    const unsubscribe = killSwitch.subscribe((status) => {
      setKillSwitchActive(status.isActive);
    });

    return unsubscribe;
  }, []);

  const handleSaveWorkflow = () => {
    if (workflow) {
      saveWorkflow(workflow);
    }
  };

  const handleLoadClick = () => {
    fileInputRef.current?.click();
  };

  const handleAddNode = (nodeType) => {
    const initialPosition = { x: 100, y: 100 };
    addNode({
      id: `${nodeType}-${Date.now()}`,
      type: nodeType,
      position: initialPosition,
      config: {}
    });
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        const workflowData = await loadWorkflow(file);
        onLoadWorkflow(workflowData);
      } catch (error) {
        console.error('Error loading workflow:', error);
        alert('Error loading workflow file');
      }
    }
  };

  const handleExecuteWorkflow = async () => {
    if (!workflow || !workflow.nodes.length) {
      alert('No workflow to execute');
      return;
    }

    // Check kill switch
    if (killSwitch.isEnabled()) {
      alert('⚠️ Kill Switch is ACTIVE! Order execution is blocked.\n\nDeactivate the kill switch to execute workflows with order nodes.');
      return;
    }

    setIsExecuting(true);
    try {
      // Start with data source nodes
      const dataNodes = workflow.nodes.filter(node => node.type === 'marketData');
      for (const node of dataNodes) {
        await executeNode(node, workflow);
      }

    } catch (error) {
      console.error('Error executing workflow:', error);
      alert('Error executing workflow: ' + error.message);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleToggleKillSwitch = () => {
    if (killSwitchActive) {
      const confirm = window.confirm('Deactivate kill switch? This will allow order execution.');
      if (confirm) {
        killSwitch.deactivate();
      }
    } else {
      const reason = window.prompt('Activate kill switch? Enter reason:', 'Manual activation');
      if (reason !== null) {
        killSwitch.activate(reason || 'Manual activation');
      }
    }
  };

  return (
    <>
      {/* Fixed Header */}
      <div className="fixed top-0 left-0 right-0 bg-white shadow-lg z-50">
        <div className="max-w-7xl mx-auto px-4 py-2">
          <div className="flex items-center justify-between">
            {/* Title Section */}
            <div className="flex items-center space-x-4">
              <h1 className="text-xl font-semibold text-gray-800">Algorithm Builder</h1>
              <div className="h-6 w-px bg-gray-300"></div>
              <span className="text-sm text-gray-600">Workflow Actions</span>
            </div>

            {/* Actions Section */}
            <div className="flex items-center space-x-3">
              {/* Kill Switch Button */}
              <button
                onClick={handleToggleKillSwitch}
                className={`px-3 py-1.5 text-white rounded-md transition-colors flex items-center text-sm font-semibold ${
                  killSwitchActive
                    ? 'bg-red-600 hover:bg-red-700 animate-pulse'
                    : 'bg-green-600 hover:bg-green-700'
                }`}
                title={killSwitchActive ? 'Kill switch ACTIVE - Orders blocked' : 'Kill switch inactive - Orders allowed'}
              >
                <span className="mr-1">{killSwitchActive ? '🔴' : '🟢'}</span>
                {killSwitchActive ? 'KILL SWITCH ON' : 'Kill Switch'}
              </button>

              <div className="h-6 w-px bg-gray-300"></div>

              <button
                onClick={handleSaveWorkflow}
                className="px-3 py-1.5 bg-green-500 text-white rounded-md hover:bg-green-600 transition-colors flex items-center text-sm"
              >
                <span className="mr-1">💾</span>
                Save
              </button>

              <button
                onClick={handleLoadClick}
                className="px-3 py-1.5 bg-gray-500 text-white rounded-md hover:bg-gray-600 transition-colors flex items-center text-sm"
              >
                <span className="mr-1">📂</span>
                Load
              </button>

              <button
                onClick={handleExecuteWorkflow}
                disabled={isExecuting || killSwitchActive}
                className={`px-3 py-1.5 text-white rounded-md transition-colors flex items-center text-sm ${
                  isExecuting
                    ? 'bg-yellow-500'
                    : killSwitchActive
                    ? 'bg-gray-400 cursor-not-allowed'
                    : 'bg-purple-500 hover:bg-purple-600'
                }`}
                title={killSwitchActive ? 'Blocked by kill switch' : ''}
              >
                <span className="mr-1">{isExecuting ? '⚡' : '▶️'}</span>
                {isExecuting ? 'Executing...' : 'Execute'}
              </button>

              <button
                onClick={() => setShowSafetyPanel(!showSafetyPanel)}
                className="px-3 py-1.5 bg-blue-500 text-white rounded-md hover:bg-blue-600 transition-colors flex items-center text-sm"
                title="Safety Limits & Risk Management"
              >
                <span className="mr-1">🛡️</span>
                Safety
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Floating Action Button for Add Node */}
      <div className="fixed left-6 top-20 z-40">
        <div className="relative">
          <button
            onClick={() => setShowNodeMenu(!showNodeMenu)}
            className="w-12 h-12 rounded-full shadow-lg flex items-center justify-center text-white text-2xl
              transition-all duration-200 hover:scale-110
              bg-blue-500 hover:bg-blue-600"
            title="Add node"
          >
            <span className={`transition-transform duration-200 ${showNodeMenu ? 'rotate-45' : ''}`}>+</span>
          </button>

          {showNodeMenu && (
            <div className="absolute top-14 left-0">
              <NodeCreationMenu
                onNodeSelect={(nodeType) => {
                  handleAddNode(nodeType);
                  setShowNodeMenu(false);
                }}
                onClose={() => setShowNodeMenu(false)}
              />
            </div>
          )}
        </div>
      </div>

      {/* Safety Panel Modal */}
      {showSafetyPanel && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl p-6 max-w-2xl w-full mx-4">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-gray-800">🛡️ Safety Limits & Risk Management</h2>
              <button
                onClick={() => setShowSafetyPanel(false)}
                className="text-gray-500 hover:text-gray-700 text-2xl"
              >
                ×
              </button>
            </div>

            <SafetyPanel />
          </div>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept=".json"
        onChange={handleFileChange}
        className="hidden"
      />
    </>
  );
};

// Safety Panel Component
const SafetyPanel = () => {
  const [config, setConfig] = React.useState(safetyLimits.getConfig());
  const [stats, setStats] = React.useState(safetyLimits.getDailyStats());

  const handleConfigChange = (key, value) => {
    const newConfig = { ...config, [key]: parseFloat(value) || 0 };
    setConfig(newConfig);
    safetyLimits.updateConfig(newConfig);
  };

  React.useEffect(() => {
    const interval = setInterval(() => {
      setStats(safetyLimits.getDailyStats());
    }, 5000);

    return () => clearInterval(interval);
  }, []);

  const pnlColor = stats.realizedPnL >= 0 ? 'text-green-600' : 'text-red-600';
  const winRate = stats.tradesCount > 0 ? ((stats.winsCount / stats.tradesCount) * 100).toFixed(1) : 0;

  return (
    <div className="space-y-6">
      {/* Daily Stats */}
      <div>
        <h3 className="text-lg font-semibold mb-3">Today's Statistics</h3>
        <div className="grid grid-cols-2 gap-4">
          <div className="bg-gray-100 p-3 rounded">
            <div className="text-sm text-gray-600">Realized P&L</div>
            <div className={`text-xl font-bold ${pnlColor}`}>
              ₹{stats.realizedPnL.toLocaleString('en-IN')}
            </div>
          </div>
          <div className="bg-gray-100 p-3 rounded">
            <div className="text-sm text-gray-600">Total Trades</div>
            <div className="text-xl font-bold text-gray-800">{stats.tradesCount}</div>
          </div>
          <div className="bg-gray-100 p-3 rounded">
            <div className="text-sm text-gray-600">Win Rate</div>
            <div className="text-xl font-bold text-gray-800">
              {winRate}% <span className="text-sm">({stats.winsCount}W / {stats.losesCount}L)</span>
            </div>
          </div>
          <div className="bg-gray-100 p-3 rounded">
            <div className="text-sm text-gray-600">Last Reset</div>
            <div className="text-sm text-gray-800">{stats.lastResetDate}</div>
          </div>
        </div>
      </div>

      {/* Configuration */}
      <div>
        <h3 className="text-lg font-semibold mb-3">Risk Limits Configuration</h3>
        <div className="space-y-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Total Capital (₹)
            </label>
            <input
              type="number"
              value={config.totalCapital}
              onChange={(e) => handleConfigChange('totalCapital', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Max Risk Per Trade (%)
              </label>
              <input
                type="number"
                step="0.1"
                value={(config.maxRiskPerTrade * 100).toFixed(1)}
                onChange={(e) => handleConfigChange('maxRiskPerTrade', e.target.value / 100)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Max Daily Loss (%)
              </label>
              <input
                type="number"
                step="0.1"
                value={(config.maxDailyLoss * 100).toFixed(1)}
                onChange={(e) => handleConfigChange('maxDailyLoss', e.target.value / 100)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Max Position Size (%)
              </label>
              <input
                type="number"
                step="0.1"
                value={(config.maxPositionSize * 100).toFixed(1)}
                onChange={(e) => handleConfigChange('maxPositionSize', e.target.value / 100)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Max Open Positions
              </label>
              <input
                type="number"
                value={config.maxOpenPositions}
                onChange={(e) => handleConfigChange('maxOpenPositions', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Calculated Limits */}
      <div className="bg-blue-50 p-4 rounded">
        <h4 className="font-semibold mb-2 text-blue-900">Calculated Limits</h4>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <div>
            <span className="text-blue-700">Max Risk/Trade:</span>
            <span className="ml-2 font-semibold">₹{(config.totalCapital * config.maxRiskPerTrade).toLocaleString('en-IN')}</span>
          </div>
          <div>
            <span className="text-blue-700">Max Daily Loss:</span>
            <span className="ml-2 font-semibold">₹{(config.totalCapital * config.maxDailyLoss).toLocaleString('en-IN')}</span>
          </div>
          <div>
            <span className="text-blue-700">Max Position Value:</span>
            <span className="ml-2 font-semibold">₹{(config.totalCapital * config.maxPositionSize).toLocaleString('en-IN')}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Toolbar;
