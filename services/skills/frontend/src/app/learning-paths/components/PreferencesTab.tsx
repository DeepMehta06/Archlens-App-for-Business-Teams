'use client'

import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { Save, Clock, Calendar, Bell, BookOpen, Settings } from 'lucide-react'
import { tw, components, utils, fonts } from '@/config/design-system'
import { createClient } from '@/utils/supabase/client'
import { toast } from 'react-hot-toast'

interface PreferencesTabProps {
  userId: string
}

interface PathPreferences {
  daily_learning_hours: number
  preferred_days: number[]
  avoid_days: number[]
  preferred_start_time: string
  preferred_end_time: string
  learning_style_preferences: {
    visual: boolean
    auditory: boolean
    kinesthetic: boolean
    reading: boolean
  }
  timezone: string
  notification_preferences: {
    email_reminders: boolean
    push_notifications: boolean
    daily_digest: boolean
    weekly_summary: boolean
  }
}

const defaultPreferences: PathPreferences = {
  daily_learning_hours: 1.0,
  preferred_days: [1, 2, 3, 4, 5], // Monday to Friday
  avoid_days: [],
  preferred_start_time: '09:00',
  preferred_end_time: '17:00',
  learning_style_preferences: {
    visual: true,
    auditory: false,
    kinesthetic: false,
    reading: true
  },
  timezone: 'UTC',
  notification_preferences: {
    email_reminders: true,
    push_notifications: false,
    daily_digest: true,
    weekly_summary: true
  }
}

const daysOfWeek = [
  { value: 1, label: 'Monday', short: 'Mon' },
  { value: 2, label: 'Tuesday', short: 'Tue' },
  { value: 3, label: 'Wednesday', short: 'Wed' },
  { value: 4, label: 'Thursday', short: 'Thu' },
  { value: 5, label: 'Friday', short: 'Fri' },
  { value: 6, label: 'Saturday', short: 'Sat' },
  { value: 0, label: 'Sunday', short: 'Sun' }
]

const timezones = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Asia/Tokyo',
  'Asia/Shanghai',
  'Asia/Kolkata',
  'Australia/Sydney'
]

export function PreferencesTab({ userId }: PreferencesTabProps) {
  const [preferences, setPreferences] = useState<PathPreferences>(defaultPreferences)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [hasExistingPreferences, setHasExistingPreferences] = useState(false)

  useEffect(() => {
    loadPreferences()
  }, [userId])

  const loadPreferences = async () => {
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('path_preferences')
        .select('*')
        .eq('user_id', userId)
        .single()

      if (error && error.code !== 'PGRST116') { // PGRST116 is "not found"
        console.error('Error loading preferences:', error)
        toast.error('Failed to load preferences')
        return
      }

      if (data) {
        setHasExistingPreferences(true)
        setPreferences({
          daily_learning_hours: Number(data.daily_learning_hours) || 1.0,
          preferred_days: data.preferred_days || [1, 2, 3, 4, 5],
          avoid_days: data.avoid_days || [],
          preferred_start_time: data.preferred_start_time || '09:00',
          preferred_end_time: data.preferred_end_time || '17:00',
          learning_style_preferences: data.learning_style_preferences || defaultPreferences.learning_style_preferences,
          timezone: data.timezone || 'UTC',
          notification_preferences: data.notification_preferences || defaultPreferences.notification_preferences
        })
      }
    } catch (error) {
      console.error('Error loading preferences:', error)
      toast.error('Failed to load preferences')
    } finally {
      setLoading(false)
    }
  }

  const savePreferences = async () => {
    setSaving(true)
    try {
      const supabase = createClient()
      
      const dataToSave = {
        user_id: userId,
        daily_learning_hours: preferences.daily_learning_hours,
        preferred_days: preferences.preferred_days,
        avoid_days: preferences.avoid_days,
        preferred_start_time: preferences.preferred_start_time,
        preferred_end_time: preferences.preferred_end_time,
        learning_style_preferences: preferences.learning_style_preferences,
        timezone: preferences.timezone,
        notification_preferences: preferences.notification_preferences,
        updated_at: new Date().toISOString()
      }

      let result
      if (hasExistingPreferences) {
        result = await supabase
          .from('path_preferences')
          .update(dataToSave)
          .eq('user_id', userId)
      } else {
        result = await supabase
          .from('path_preferences')
          .insert(dataToSave)
      }

      if (result.error) {
        throw result.error
      }

      setHasExistingPreferences(true)
      toast.success('Preferences saved successfully!')
    } catch (error) {
      console.error('Error saving preferences:', error)
      toast.error('Failed to save preferences')
    } finally {
      setSaving(false)
    }
  }

  const updatePreferences = (key: keyof PathPreferences, value: any) => {
    setPreferences(prev => ({
      ...prev,
      [key]: value
    }))
  }

  const updateNestedPreferences = (parentKey: keyof PathPreferences, childKey: string, value: any) => {
    setPreferences(prev => ({
      ...prev,
      [parentKey]: {
        ...prev[parentKey] as any,
        [childKey]: value
      }
    }))
  }

  const toggleDay = (day: number, isPreferred: boolean) => {
    if (isPreferred) {
      const newPreferred = preferences.preferred_days.includes(day)
        ? preferences.preferred_days.filter(d => d !== day)
        : [...preferences.preferred_days, day]
      updatePreferences('preferred_days', newPreferred)
    } else {
      const newAvoid = preferences.avoid_days.includes(day)
        ? preferences.avoid_days.filter(d => d !== day)
        : [...preferences.avoid_days, day]
      updatePreferences('avoid_days', newAvoid)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full"></div>
      </div>
    )
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className={utils.cn('p-4 sm:p-6 lg:p-8 rounded-2xl', tw.bg.card, tw.border.primary)}
    >
      <div className="max-w-4xl mx-auto space-y-8">
        {/* Header */}
        <div className="text-center">
          <h2 className={utils.cn(tw.typography.sectionHeading, 'mb-2')}>
            Learning Preferences
          </h2>
          <p className={tw.text.secondary}>
            Configure your learning schedule and preferences to create personalized roadmaps
          </p>
        </div>

        {/* Learning Schedule */}
        <div className="space-y-6">
                     <div className="flex items-center gap-3 mb-4">
             <Clock className="h-5 w-5 text-blue-400" />
             <h3 className={tw.typography.cardHeading}>Learning Schedule</h3>
           </div>
 
           <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
             {/* Daily Learning Hours */}
             <div className="space-y-3">
               <label className={utils.cn(tw.typography.smallLabel, 'block uppercase tracking-wider')}>
                 Daily Learning Hours
               </label>
               <div className="relative">
                 <input
                   type="number"
                   min="0.5"
                   max="8"
                   step="0.5"
                   value={preferences.daily_learning_hours}
                   onChange={(e) => updatePreferences('daily_learning_hours', Number(e.target.value))}
                   className={utils.cn(
                     'w-full px-4 py-3 rounded-lg border',
                     tw.bg.interactive,
                     tw.text.primary,
                     tw.border.primary,
                     'focus:outline-none focus:ring-2 focus:ring-blue-500/50'
                   )}
                 />
                 <span className={utils.cn(tw.text.tertiary, 'absolute right-3 top-1/2 transform -translate-y-1/2 text-sm')}>
                   hours
                 </span>
               </div>
             </div>
 
             {/* Timezone */}
             <div className="space-y-3">
               <label className={utils.cn(tw.typography.smallLabel, 'block uppercase tracking-wider')}>
                 Timezone
               </label>
               <select
                 value={preferences.timezone}
                 onChange={(e) => updatePreferences('timezone', e.target.value)}
                 className={utils.cn(
                   'w-full px-4 py-3 rounded-lg border',
                   tw.bg.interactive,
                   tw.text.primary,
                   tw.border.primary,
                   'focus:outline-none focus:ring-2 focus:ring-blue-500/50'
                 )}
               >
                 {timezones.map(tz => (
                   <option key={tz} value={tz}>{tz}</option>
                 ))}
               </select>
             </div>
 
             {/* Preferred Start Time */}
             <div className="space-y-3">
               <label className={utils.cn(tw.typography.smallLabel, 'block uppercase tracking-wider')}>
                 Preferred Start Time
               </label>
               <input
                 type="time"
                 value={preferences.preferred_start_time}
                 onChange={(e) => updatePreferences('preferred_start_time', e.target.value)}
                 className={utils.cn(
                   'w-full px-4 py-3 rounded-lg border',
                   tw.bg.interactive,
                   tw.text.primary,
                   tw.border.primary,
                   'focus:outline-none focus:ring-2 focus:ring-blue-500/50'
                 )}
               />
             </div>
 
             {/* Preferred End Time */}
             <div className="space-y-3">
               <label className={utils.cn(tw.typography.smallLabel, 'block uppercase tracking-wider')}>
                 Preferred End Time
               </label>
               <input
                 type="time"
                 value={preferences.preferred_end_time}
                 onChange={(e) => updatePreferences('preferred_end_time', e.target.value)}
                 className={utils.cn(
                   'w-full px-4 py-3 rounded-lg border',
                   tw.bg.interactive,
                   tw.text.primary,
                   tw.border.primary,
                   'focus:outline-none focus:ring-2 focus:ring-blue-500/50'
                 )}
               />
             </div>
           </div>
 
           {/* Preferred Days */}
           <div className="space-y-3">
             <label className={utils.cn(tw.typography.smallLabel, 'block uppercase tracking-wider')}>
               Preferred Learning Days
             </label>
            <div className="grid grid-cols-7 gap-2">
              {daysOfWeek.map(day => (
                <button
                  key={day.value}
                  onClick={() => toggleDay(day.value, true)}
                  className={utils.cn(
                    'p-3 rounded-lg text-sm font-medium transition-all duration-200',
                    'focus:outline-none focus:ring-2 focus:ring-blue-500/50',
                    preferences.preferred_days.includes(day.value)
                      ? `${tw.bgAccent.blue} ${tw.text.blue} ${tw.border.blue} border`
                      : `${tw.bg.nested} ${tw.text.secondary} ${tw.hover.subtle} border border-transparent hover:border-gray-700`
                  )}
                >
                  <div className="text-center">
                    <div className="hidden sm:block">{day.label}</div>
                    <div className="sm:hidden">{day.short}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>

                     {/* Avoid Days */}
           <div className="space-y-3">
             <label className={utils.cn(tw.typography.smallLabel, 'block uppercase tracking-wider')}>
               Days to Avoid
             </label>
            <div className="grid grid-cols-7 gap-2">
              {daysOfWeek.map(day => (
                <button
                  key={day.value}
                  onClick={() => toggleDay(day.value, false)}
                  className={utils.cn(
                    'p-3 rounded-lg text-sm font-medium transition-all duration-200',
                    'focus:outline-none focus:ring-2 focus:ring-red-500/50',
                    preferences.avoid_days.includes(day.value)
                      ? `${tw.bgAccent.rose} ${tw.text.rose} ${tw.border.rose} border`
                      : `${tw.bg.nested} ${tw.text.secondary} ${tw.hover.subtle} border border-transparent hover:border-gray-700`
                  )}
                >
                  <div className="text-center">
                    <div className="hidden sm:block">{day.label}</div>
                    <div className="sm:hidden">{day.short}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>

                 {/* Learning Style Preferences */}
         <div className="space-y-6">
           <div className="flex items-center gap-3 mb-4">
             <BookOpen className="h-5 w-5 text-blue-400" />
             <h3 className={tw.typography.cardHeading}>Learning Style Preferences</h3>
           </div>
 
           <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
             {Object.entries(preferences.learning_style_preferences).map(([style, enabled]) => (
               <label key={style} className="flex items-center space-x-3 cursor-pointer">
                 <input
                   type="checkbox"
                   checked={enabled}
                   onChange={(e) => updateNestedPreferences('learning_style_preferences', style, e.target.checked)}
                   className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                 />
                 <span className={utils.cn(tw.typography.smallLabel, 'capitalize')}>
                   {style}
                 </span>
               </label>
             ))}
           </div>
         </div>
 
         {/* Notification Preferences */}
         <div className="space-y-6">
           <div className="flex items-center gap-3 mb-4">
             <Bell className="h-5 w-5 text-blue-400" />
             <h3 className={tw.typography.cardHeading}>Notification Preferences</h3>
           </div>
 
           <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
             {Object.entries(preferences.notification_preferences).map(([pref, enabled]) => (
               <label key={pref} className="flex items-center space-x-3 cursor-pointer">
                 <input
                   type="checkbox"
                   checked={enabled}
                   onChange={(e) => updateNestedPreferences('notification_preferences', pref, e.target.checked)}
                   className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                 />
                 <span className={utils.cn(tw.typography.smallLabel, 'capitalize')}>
                   {pref.replace(/_/g, ' ')}
                 </span>
               </label>
             ))}
           </div>
         </div>

        {/* Save Button */}
        <div className="flex justify-center pt-6">
          <button
            onClick={savePreferences}
            disabled={saving}
            className={utils.cn(
              components.button.primary,
              'px-8 py-3 text-base font-medium',
              'focus:outline-none focus:ring-2 focus:ring-blue-500/50',
              saving && 'opacity-50 cursor-not-allowed'
            )}
          >
            <div className="flex items-center gap-2">
              {saving ? (
                <div className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              <span>{saving ? 'Saving...' : 'Save Preferences'}</span>
            </div>
          </button>
        </div>
      </div>
    </motion.div>
  )
} 