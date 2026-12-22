"""Forge Remote adapter for Skills service.

Exposes the existing skill-matrix generation, competency scoring and gap analysis to the
ArchLens Forge app behind Forge Invocation Token authentication. It adds tenant isolation,
asynchronous jobs and team aggregation; the Skills service algorithms are called, not copied.
"""
