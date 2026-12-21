# Adivirtus AI Platform - Documentation Index

Welcome to the comprehensive documentation for the Adivirtus AI Platform - an enterprise skill assessment and HR analytics solution.

## 📚 Documentation Overview

This documentation directory contains all project-related documentation, feature specifications, and implementation guides that were previously scattered across the codebase.

## 📁 Documentation Structure

### Core Documentation
- **[Project README](./project-readme.md)** - Complete project documentation with setup instructions
- **[CHANGELOG](./CHANGELOG.md)** - Version history and release notes
- **[CHANGELOG_RULES](./CHANGELOG_RULES.md)** - Guidelines for maintaining changelog

### Feature Documentation
- **[Enhanced Skills System](./ENHANCED_SKILLS_SYSTEM.md)** - Comprehensive skills assessment system
- **[Voice Transcription Improvements](./VOICE_TRANSCRIPTION_IMPROVEMENTS.md)** - Voice feature enhancements
- **[LiteLLM Integration](./README_LITELLM_INTEGRATION.md)** - AI model integration documentation

### Component Documentation
- **[Frontend Config](./frontend-config-readme.md)** - Design system and configuration guide
- **[Learning Profile](./learning-profile-readme.md)** - Learning profile component documentation

## 🏗 Project Architecture

### Frontend (Next.js 15)
- **Framework**: Next.js with App Router
- **Language**: TypeScript 5.0
- **Styling**: Tailwind CSS 4.0
- **UI Components**: Custom Design System + Radix UI
- **State Management**: React Query (TanStack Query)

### Backend (Django 5.2)
- **Framework**: Django + Django REST Framework
- **Language**: Python 3.11+
- **AI Integration**: OpenAI, CrewAI, LiteLLM
- **Database**: Supabase (PostgreSQL)
- **Authentication**: Supabase Auth

### Tests
All backend tests are now organized in `backend/tests/` directory. See the [Backend Tests README](../backend/tests/README.md) for details.

## 🚀 Quick Start

1. **Setup Environment**
   ```bash
   # Backend
   cd backend
   source venv/bin/activate
   pip install -r requirements.txt
   
   # Frontend
   cd frontend
   npm install
   ```

2. **Environment Variables**
   - Copy `.env.example` files
   - Configure Supabase credentials
   - Set up OpenAI API keys

3. **Run Development Servers**
   ```bash
   # Backend (Django)
   cd backend
   python manage.py runserver
   
   # Frontend (Next.js)
   cd frontend
   npm run dev
   ```

## 📖 Key Features

### 🎯 AI-Powered Assessments
- Technical skill evaluation
- Soft skills assessment  
- Domain knowledge testing
- SOP compliance verification

### 📊 HR Analytics Dashboard
- Real-time workforce insights
- Skill gap analysis
- Performance metrics
- Team analytics

### 🔍 Gap Analysis
- Automated skill deficiency detection
- Personalized learning recommendations
- Progress tracking
- ROI analysis

### 📈 Visual Reports
- Interactive skill trees
- Competency heatmaps
- Progress charts
- Executive dashboards

## 🔧 Development

### Code Organization
```
adivirtus-ai/
├── frontend/           # Next.js application
│   ├── src/app/       # App Router pages
│   ├── src/components/# React components
│   └── src/types/     # TypeScript definitions
├── backend/           # Django application
│   ├── tests/         # All test files (newly organized)
│   ├── api/           # API endpoints
│   └── assessments/   # Core assessment logic
└── documentation/     # All documentation (this folder)
```

### Testing
- **Backend Tests**: Located in `backend/tests/`
- **Frontend Tests**: Located in `frontend/src/__tests__/`
- **E2E Tests**: Cypress or Playwright setup

### Contributing
1. Follow the changelog rules in `CHANGELOG_RULES.md`
2. Update relevant documentation when making changes
3. Add tests for new features
4. Follow the existing code style and patterns

## 🔐 Security & Authentication

- Role-based access control (RBAC)
- Supabase Authentication
- JWT token management
- Secure API endpoints
- Data encryption at rest

## 📱 Responsive Design

The platform is fully responsive and works across:
- Desktop browsers
- Tablets
- Mobile devices
- Progressive Web App (PWA) support

## 🌐 Deployment

### Frontend (Vercel)
- Automatic deployments from `main` branch
- Environment variables configured
- Custom domain support

### Backend (Railway/Render)
- Docker containerization
- Automatic scaling
- Database migrations
- Environment management

## 📞 Support

For technical support or feature requests:
1. Check the relevant documentation first
2. Review the CHANGELOG for recent updates
3. Create an issue with detailed description
4. Follow the contribution guidelines

---

## 📋 Files in This Directory

- `CHANGELOG.md` - Version history and release notes
- `CHANGELOG_RULES.md` - Guidelines for maintaining changelog
- `ENHANCED_SKILLS_SYSTEM.md` - Skills assessment system documentation
- `README_LITELLM_INTEGRATION.md` - AI model integration guide
- `VOICE_TRANSCRIPTION_IMPROVEMENTS.md` - Voice feature documentation
- `frontend-config-readme.md` - Frontend design system guide
- `learning-profile-readme.md` - Learning profile component docs
- `project-readme.md` - Complete project setup and usage guide

*Last updated: January 2025*  
*For the latest updates, see [CHANGELOG.md](./CHANGELOG.md)* 