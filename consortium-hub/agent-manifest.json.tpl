{
  "brand": "Consortium Hub",
  "networks": [
    {
      "name": "consortium_hub",
      "front_man": "hub_coordinator",
      "hocon": "./consortium_hub.network.json",
      "description": "See which witnessed assay results the consortium still needs, and ask a partner's notebook how to provide them. You get a link that opens the guided walkthrough there.",
      "tags": [
        "agentified-website",
        "consortium"
      ],
      "sample_queries": [
        "What does the consortium still need from us?",
        "How do we log the ABL1 binding result for D-101 in the partner's notebook?",
        "How do we get EXP-0412 witnessed?"
      ]
    }
  ],
  "llm_router": {
    "base_url": "https://api.otari.ai/api/v1",
    "mock": false,
    "byok_router": "https://api.otari.ai/api/v1"
  },
  "allowed_peers": [
    "{{BENCHWISE_ORIGIN}}",
    "{{LABTRACK_ORIGIN}}"
  ],
  "peer_policy": {
    "mode": "closed",
    "deny_origins": [],
    "note": "Calls only Benchwise and LabTrack, the partner lab notebooks in allowed_peers, and only after the visitor agrees on a consent card. A visitor can add another site by address; that site is only read and asked after the visitor agrees, and is never part of the chat's partner list."
  },
  "agent_mcp": {
    "protocol": "nsdeploy-agent-mcp/v1",
    "network": "consortium_hub",
    "front_man": "hub_coordinator",
    "available": false,
    "reason": "This is a static bundle; a public MCP facade requires an application host."
  },
  "theme": {
    "primary": "#0f766e"
  },
  "linking": {
    "protocol": "nsdeploy-link/v1",
    "exports": [
      {
        "network": "consortium_hub",
        "front_man": "hub_coordinator",
        "aliases": [
          "consortium_hub",
          "hub_coordinator"
        ],
        "url": "consortium_hub"
      }
    ],
    "imports": [],
    "link_updates": {
      "mode": "browser-local"
    }
  },
  "deployment": {
    "mode": "static",
    "self_contained_runtime": true,
    "browser_mock": false,
    "direct_byok": true,
    "direct_mcp_requires_cors": true,
    "public_mcp_facade": false
  },
  "actions": {
    "version": 1,
    "module": "./site-actions.js",
    "bridge": "./bridge/action-bridge.html",
    "agentTools": [
      "get_hub_state",
      "find_partner"
    ]
  }
}
