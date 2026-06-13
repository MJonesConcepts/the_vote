# Android Telecom VoIP Implementation Guide

## Building a Samsung-Compatible Self-Managed VoIP Calling System for Capacitor + LiveKit

Version 1.0

---

# Executive Summary

This guide documents the findings from troubleshooting the Iswi Android VoIP implementation and provides a practical blueprint for building a modern Android self-managed Telecom application that behaves similarly to WhatsApp, Signal, Telegram, Discord, and Google Meet.

The objective is:

* Receive VoIP calls via FCM
* Wake a locked Android device
* Present native Answer / Decline controls
* Support Samsung One UI
* Support Android 14, 15 and future Android 16 behavior
* Integrate with LiveKit
* Integrate with Capacitor
* Avoid crashes and lockscreen issues

---

# Important Discovery

The issue is NOT:

* FCM
* Telecom registration
* PhoneAccount registration
* Notification permissions
* Foreground service startup

Logs confirmed all of those are functioning correctly.

The issue is architectural.

Modern Android expects:

FCM
↓
Telecom
↓
Native Call UI
↓
Answer
↓
Active Call
↓
Main Application UI

NOT:

FCM
↓
Telecom
↓
WebView / Capacitor Activity

Especially on Samsung devices.

---

# Existing Iswi Architecture

Current stack:

Android App

* Capacitor
* BridgeActivity
* WebView

Calling

* LiveKit WebRTC

Signaling

* Firebase Cloud Messaging

Telecom

* Self-managed ConnectionService

Device

* Samsung Galaxy S22

Target SDK

* 36

---

# What The Logs Proved

The following sequence succeeds:

FCM received
↓
VoiceConnectionService starts
↓
Foreground service starts
↓
CallStyle notification created
↓
TelecomManager.addNewIncomingCall()
↓
onCreateIncomingConnection()
↓
Call enters RINGING state
↓
IncomingCallActivity launches
↓
IncomingCallActivity renders

Therefore:

Telecom is functioning.

---

# Why Samsung Behaves Differently

Samsung One UI places additional restrictions on:

* Full-screen intents
* Wake behavior
* Lock screen overlays
* Self-managed VoIP applications

Samsung treats:

PROPERTY_SELF_MANAGED

calls differently from:

* PSTN calls
* Default dialer calls

This means that:

showWhenLocked

is often insufficient by itself.

---

# Recommended Architecture

## Layer 1 - Native Telecom Layer

Components:

FcmService
VoiceConnectionService
IswiConnection
IncomingCallActivity
InCallActivity

Responsibilities:

* Incoming calls
* Answer
* Reject
* Mute
* Speaker
* Audio routing
* Telecom integration
* Lock screen handling

No WebView.

No Capacitor.

No LiveKit initialization.

---

## Layer 2 - Application Layer

Components:

MainActivity
Capacitor
LiveKit
React
Web Application

Responsibilities:

* Video UI
* Messaging
* Participant UI
* Advanced controls

---

# Critical Rule

Incoming call handling must be 100% native.

Do NOT:

* Launch MainActivity during ringing
* Launch BridgeActivity during ringing
* Initialize LiveKit during ringing
* Initialize WebRTC during ringing

---

# Correct Call Flow

Incoming Call

FCM
↓
VoiceConnectionService
↓
addNewIncomingCall()
↓
onCreateIncomingConnection()
↓
connection.setRinging()
↓
IncomingCallActivity

Answer

IncomingCallActivity
↓
connection.onAnswer()
↓
connection.setActive()
↓
Native InCallActivity

Only after unlock:

InCallActivity
↓
MainActivity
↓
LiveKit
↓
WebRTC

---

# IncomingCallActivity Requirements

IncomingCallActivity must:

Display:

* Caller name
* Caller avatar
* Answer button
* Decline button

Only.

No WebView.

No Capacitor.

No BridgeActivity.

No LiveKit.

---

# InCallActivity Requirements

After Answer:

Display:

* Call timer
* Mute
* Speaker
* End call

Remain native.

Do not immediately launch MainActivity.

---

# MainActivity Launch Rules

Do NOT launch MainActivity:

* During ringing
* During lockscreen state

Launch only:

* After answer
* After call is active
* Preferably after device unlock

---

# Android Manifest Configuration

IncomingCallActivity

Required:

android:showWhenLocked="true"

android:turnScreenOn="true"

android:excludeFromRecents="true"

android:launchMode="singleTop"

Recommended:

android:exported="false"

---

# IncomingCallActivity Setup

onCreate():

setShowWhenLocked(true)

setTurnScreenOn(true)

requestDismissKeyguard()

Window flags:

FLAG_KEEP_SCREEN_ON

FLAG_ALLOW_LOCK_WHILE_SCREEN_ON

---

# Telecom Configuration

PhoneAccount

Use:

CAPABILITY_SELF_MANAGED

Required permissions:

MANAGE_OWN_CALLS

FOREGROUND_SERVICE_PHONE_CALL

POST_NOTIFICATIONS

USE_FULL_SCREEN_INTENT

---

# Foreground Service

Use:

foregroundServiceType="phoneCall"

Avoid:

camera

microphone

location

during incoming call state.

---

# Audio Handling

During ringing:

Allowed:

* Native ringtone

Not allowed:

* LiveKit
* Chromium audio
* WebRTC audio
* Microphone access

Reason:

Android 14+

Audio hardening blocks background microphone access.

---

# Audio Focus Problems

Log indication:

AudioHardening focus request ignored

This indicates:

Chromium/WebRTC is requesting focus too early.

Fix:

Do not initialize WebRTC until Answer.

---

# Full Screen Intent

Use:

NotificationCompat.CallStyle

and

setFullScreenIntent()

Do not rely on:

startActivity()

from:

* FCM
* Service
* Receiver

---

# Samsung Specific Issues

Problem:

IncomingCallActivity renders but appears behind lockscreen.

Cause:

Samsung suppresses arbitrary application activities over secure keyguard.

Solution:

Keep call UI native.

Allow Telecom to own ringing state.

Do not immediately switch to MainActivity.

---

# Recommended Test Application

Before modifying Iswi further:

Build a dedicated test application.

Purpose:

Validate Telecom behavior independently of Capacitor.

---

# Test App Components

Only:

FcmService

VoiceConnectionService

ConnectionService

IncomingCallActivity

InCallActivity

No:

* Capacitor
* WebView
* LiveKit
* Authentication
* React

---

# Test Cases

Test 1

Incoming call on unlocked device

Expected:

IncomingCallActivity visible

---

Test 2

Incoming call on locked device

Expected:

IncomingCallActivity visible

---

Test 3

Answer while locked

Expected:

InCallActivity visible

---

Test 4

Remain on native InCallActivity

Expected:

Call remains functional

---

Test 5

Launch MainActivity after unlock

Expected:

No lockscreen suppression

---

# Troubleshooting Guide

Problem:

IncomingCallActivity never appears

Check:

* Full-screen intent
* Notification permissions
* USE_FULL_SCREEN_INTENT

---

Problem:

Call appears but answer fails

Check:

* Connection.onAnswer()
* setActive()

---

Problem:

MainActivity behind lockscreen

Check:

* Launch timing
* Device lock state
* Avoid direct transition during ringing

---

Problem:

Audio focus denied

Check:

* LiveKit initialization timing
* WebRTC startup timing

---

Problem:

Inconsistent Samsung behavior

Check:

* Full-screen intent usage
* Native-only call UI
* Telecom ownership of ringing state

---

# Recommended Next Step

Build the standalone Telecom test application first.

Do not continue debugging Iswi until:

* IncomingCallActivity works
* InCallActivity works
* Samsung lockscreen behavior is understood

Once verified:

Port the proven implementation into Iswi.

This will isolate Samsung Telecom behavior from Capacitor, WebView, LiveKit, and application-specific complexity.
