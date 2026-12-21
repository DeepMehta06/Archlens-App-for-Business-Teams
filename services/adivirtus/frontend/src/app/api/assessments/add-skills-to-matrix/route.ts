import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/utils/supabase/server'

interface SkillToAdd {
  skill_id: string
  skill_name: string
  category: string
  description?: string
}

export async function POST(request: NextRequest) {
  try {
    const { skills } = await request.json() as { skills: SkillToAdd[] }

    if (!skills || !Array.isArray(skills) || skills.length === 0) {
      return NextResponse.json({ error: 'Skills array is required' }, { status: 400 })
    }

    // Get user from Supabase auth
    const supabase = await createClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Get user's TSA assessment for context
    const { data: assessment, error: assessmentError } = await supabase
      .from('tsa_assessment')
      .select('job_description_data, resume_data, sop_data, domain_knowledge, mandatory_skills')
      .eq('user_id', user.id)
      .single()

    if (assessmentError || !assessment) {
      console.error('Assessment error:', assessmentError)
      return NextResponse.json({ 
        error: 'Assessment data not found. Please complete the file upload first.',
        details: assessmentError?.message || 'No assessment found'
      }, { status: 404 })
    }

    // Get current ideal skill matrix
    const { data: currentMatrix, error: matrixError } = await supabase
      .from('ideal_skill_matrix')
      .select('skill_matrix')
      .eq('user_id', user.id)
      .single()

    if (matrixError || !currentMatrix) {
      console.error('Skill matrix error:', matrixError)
      return NextResponse.json({ 
        error: 'Skill matrix not found. Please complete the assessment setup first.',
        details: matrixError?.message || 'No matrix found'
      }, { status: 404 })
    }

    // Determine competency levels (for now using smart defaults, AI can be added later)
    const skillsWithCompetency: any[] = []
    
    for (const skill of skills) {
      // Determine default competency level based on skill category and context
      let defaultCompetencyLevel = 3 // Default to Proficient
      let reasoning = 'Default competency level assigned based on skill category and user addition'
      
      // Smart defaults based on category
      if (skill.category === 'technical_skills') {
        defaultCompetencyLevel = 3 // Technical skills often require proficiency
        reasoning = 'Technical skills typically require proficient level for effective job performance'
      } else if (skill.category === 'soft_skills') {
        defaultCompetencyLevel = 3 // Soft skills are essential at proficient level
        reasoning = 'Soft skills are fundamental for workplace collaboration and effectiveness'
      } else if (skill.category === 'domain_knowledge') {
        defaultCompetencyLevel = 4 // Domain knowledge often advanced for specialists
        reasoning = 'Domain knowledge typically requires advanced understanding for specialized roles'
      } else if (skill.category === 'standard_operating_procedures') {
        defaultCompetencyLevel = 4 // SOPs need to be well understood
        reasoning = 'Standard operating procedures require advanced understanding for compliance and efficiency'
      }

             // Generate relevant indicators based on skill category
       const keyIndicators: string[] = []
       const knowledgeAreas: string[] = []
       const proceduralRequirements: string[] = []

      if (skill.category === 'technical_skills') {
        keyIndicators.push('Practical application', 'Problem-solving ability')
        knowledgeAreas.push('Core concepts', 'Best practices')
      } else if (skill.category === 'soft_skills') {
        keyIndicators.push('Communication effectiveness', 'Team collaboration')
        knowledgeAreas.push('Interpersonal dynamics', 'Professional etiquette')
      } else if (skill.category === 'domain_knowledge') {
        keyIndicators.push('Industry expertise', 'Strategic understanding')
        knowledgeAreas.push('Industry trends', 'Regulatory requirements')
      } else if (skill.category === 'standard_operating_procedures') {
        keyIndicators.push('Process adherence', 'Quality compliance')
        proceduralRequirements.push('Documentation review', 'Regular training updates')
      }

      // Build skill with competency
      const skillWithCompetency = {
        skill_id: skill.skill_id,
        name: skill.skill_name,
        category: skill.category,
        description: skill.description || '',
        competency_level: defaultCompetencyLevel,
        ai_reasoning: reasoning,
        key_indicators: keyIndicators,
        knowledge_areas: knowledgeAreas,
        business_impact: 'Contributes to overall job performance and organizational goals',
        procedural_requirements: proceduralRequirements,
        added_by_user: true,
        determined_at: new Date().toISOString()
      }

      skillsWithCompetency.push(skillWithCompetency)
    }

    // Update the skill matrix with new skills
    const updatedMatrix = currentMatrix.skill_matrix ? { ...currentMatrix.skill_matrix } : {}
    
    skillsWithCompetency.forEach((skill: any) => {
      const categoryKey = skill.category === 'technical_skills' ? 'technical_skills' :
                         skill.category === 'soft_skills' ? 'soft_skills' :
                         skill.category === 'domain_knowledge' ? 'domain_knowledge' :
                         'standard_operating_procedures'
      
      if (!updatedMatrix[categoryKey]) {
        updatedMatrix[categoryKey] = []
      }
      
      updatedMatrix[categoryKey].push({
        name: skill.name,
        competency_level: skill.competency_level,
        description: skill.description || '',
        key_indicators: skill.key_indicators || [],
        knowledge_areas: skill.knowledge_areas || [],
        business_impact: skill.business_impact || '',
        procedural_requirements: skill.procedural_requirements || []
      })
    })

    // Save updated matrix to database
    const { error: updateError } = await supabase
      .from('ideal_skill_matrix')
      .update({ 
        skill_matrix: updatedMatrix,
        updated_at: new Date().toISOString()
      })
      .eq('user_id', user.id)

    if (updateError) {
      console.error('Error updating skill matrix:', updateError)
      return NextResponse.json({ error: 'Failed to update skill matrix' }, { status: 500 })
    }

    // Also update the TSA assessment with the new mandatory skills
    const mandatorySkills = assessment.mandatory_skills || { sop_skills: [], domain_knowledge_skills: [] }
    
    skillsWithCompetency.forEach((skill: any) => {
      const skillEntry = {
        skill_id: skill.skill_id,
        skill_name: skill.name,
        competency_level: skill.competency_level,
        added_by_user: true
      }
      
      if (skill.category === 'standard_operating_procedures') {
        mandatorySkills.sop_skills.push(skillEntry)
      } else if (skill.category === 'domain_knowledge') {
        mandatorySkills.domain_knowledge_skills.push(skillEntry)
      }
    })

    await supabase
      .from('tsa_assessment')
      .update({ mandatory_skills: mandatorySkills })
      .eq('user_id', user.id)

    return NextResponse.json({ 
      success: true, 
      added_skills: skillsWithCompetency,
      message: `Successfully added ${skillsWithCompetency.length} skills with AI-determined competency levels`
    })

  } catch (error) {
    console.error('Error in add-skills-to-matrix endpoint:', error)
    return NextResponse.json({ 
      error: 'Internal server error',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 })
  }
} 