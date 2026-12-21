# Backend Tests

This directory contains all test files for the Adivirtus AI backend application.

## Test Files Overview

### Core System Tests
- `test.py` - Basic system functionality tests
- `test_production.py` - Production environment tests
- `test_auth_flow.py` - Authentication flow tests

### Feature-Specific Tests
- `test_auto_learning.py` - Auto learning system tests
- `test_enhanced_skills_system.py` - Enhanced skills system tests
- `test_skill_consistency.py` - Skill consistency validation tests
- `test_sop_integration.py` - Standard Operating Procedures integration tests

### Analytics Tests
- `test_hr_analytics.py` - HR analytics functionality tests
- `test_hr_auth.py` - HR authentication tests
- `test_live_updates.py` - Real-time updates tests

### AI & LLM Tests
- `test_llm_fallback.py` - LLM fallback mechanism tests

### Debug & Utility
- `debug_team_analytics.py` - Team analytics debugging utilities

## Running Tests

### Prerequisites
Make sure you have the virtual environment activated:
```bash
source venv/bin/activate
```

### Run All Tests
```bash
python -m pytest backend/tests/
```

### Run Specific Test Files
```bash
python -m pytest backend/tests/test_auth_flow.py
python -m pytest backend/tests/test_hr_analytics.py -v
```

### Run Individual Test Functions
```bash
python backend/tests/test_auto_learning.py
python backend/tests/test_enhanced_skills_system.py
```

## Test Environment
- Tests use Django's test framework
- Database: Test database (SQLite for development)
- External services: Mocked or use test environments
- Authentication: Test users and tokens

## Writing New Tests
1. Create test files with `test_` prefix
2. Follow Django test patterns
3. Use appropriate test fixtures
4. Mock external API calls
5. Test both success and failure scenarios

## Test Categories
- **Unit Tests**: Individual function/method testing
- **Integration Tests**: Component interaction testing
- **End-to-End Tests**: Full workflow testing
- **Performance Tests**: Load and stress testing 